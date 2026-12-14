import pytest

from app.ai import openrouter
from app.ai.board_chat import REJECTED_NOTE, AIResponse, Operation, to_ai_board
from app.seed import DEFAULT_BOARD


@pytest.fixture
def fake_ai(monkeypatch):
    """Replaces the AI call: records the messages and returns `fake_ai.response`."""

    class FakeAI:
        response: AIResponse
        messages: list[dict]

        def __call__(self, messages, response_format):
            assert response_format is AIResponse
            self.messages = messages
            return self.response

    fake = FakeAI()
    monkeypatch.setattr(openrouter, "ask_structured", fake)
    return fake


def op(type, **fields):
    """An operation with every field not given set to null."""
    return Operation(
        type=type, **{name: None for name in Operation.model_fields if name != "type"}
    ).model_copy(update=fields)


def chat_with_operations(auth_client, board_url, fake_ai, *operations):
    fake_ai.response = AIResponse(reply="Done", operations=list(operations))
    return auth_client.post(f"{board_url}/chat", json={"message": "change it"}).json()


def test_requires_sign_in(client):
    assert client.post("/api/boards/1/chat", json={"message": "hi"}).status_code == 401


def test_reply_only_leaves_board_untouched(auth_client, board_url, fake_ai):
    response = chat_with_operations(auth_client, board_url, fake_ai)
    assert response == {"reply": "Done", "board": None, "undoRevisionId": None}
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump(mode="json")


def test_operations_are_applied_and_saved(auth_client, board_url, fake_ai):
    response = chat_with_operations(
        auth_client,
        board_url,
        fake_ai,
        op("create_card", column_id="col-review", title=" New ", details=None),
        op("move_card", card_id="card-1", column_id="col-progress", position=0),
        op("edit_card", card_id="card-2", details="Updated"),
        op("delete_card", card_id="card-3"),
        op("rename_column", column_id="col-done", title="Done"),
    )
    board = response["board"]
    columns = {column["id"]: column for column in board["columns"]}
    new_id = columns["col-review"]["cardIds"][-1]
    assert board["cards"][new_id] == {
        "id": new_id,
        "title": "New",
        "details": "",
        "priority": None,
        "dueDate": None,
        "labels": [],
        "checklist": [],
        "archived": False,
    }
    assert columns["col-progress"]["cardIds"][0] == "card-1"
    assert "card-1" not in columns["col-backlog"]["cardIds"]
    assert board["cards"]["card-2"]["title"] == DEFAULT_BOARD.cards["card-2"].title
    assert board["cards"]["card-2"]["details"] == "Updated"
    assert "card-3" not in board["cards"]
    assert all("card-3" not in column["cardIds"] for column in board["columns"])
    assert columns["col-done"]["title"] == "Done"
    assert auth_client.get(board_url).json() == board


def test_move_within_column(auth_client, board_url, fake_ai):
    response = chat_with_operations(
        auth_client,
        board_url,
        fake_ai,
        op("move_card", card_id="card-2", column_id="col-backlog", position=0),
    )
    assert response["board"]["columns"][0]["cardIds"] == ["card-2", "card-1"]


@pytest.mark.parametrize(
    "invalid",
    [
        op("move_card", card_id="card-missing", column_id="col-backlog"),
        op("move_card", card_id="card-1", column_id="col-other"),
        op("delete_card", card_id=None),
        op("create_card", column_id="col-backlog", title=" "),
        op("rename_column", column_id="col-backlog", title=None),
        op("edit_card", card_id="card-1", due_date="next week"),
        op("create_card", column_id="col-backlog", title="x", due_date="2026-02-30"),
    ],
)
def test_invalid_operation_not_saved(auth_client, board_url, fake_ai, invalid):
    response = chat_with_operations(
        auth_client,
        board_url,
        fake_ai,
        op("rename_column", column_id="col-backlog", title="Changed"),
        invalid,
    )
    assert response == {
        "reply": "Done" + REJECTED_NOTE,
        "board": None,
        "undoRevisionId": None,
    }
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump(mode="json")


def test_create_card_with_fields(auth_client, board_url, fake_ai):
    response = chat_with_operations(
        auth_client,
        board_url,
        fake_ai,
        op(
            "create_card",
            column_id="col-backlog",
            title="Launch",
            priority="high",
            due_date="2027-01-31",
            labels=[" release ", "release", "", "web"],
        ),
    )
    board = response["board"]
    new_id = board["columns"][0]["cardIds"][-1]
    assert board["cards"][new_id] | {"id": "x"} == {
        "id": "x",
        "title": "Launch",
        "details": "",
        "priority": "high",
        "dueDate": "2027-01-31",
        "labels": ["release", "web"],
        "checklist": [],
        "archived": False,
    }


def test_edit_card_fields(auth_client, board_url, fake_ai):
    """Null keeps a field; "none", "" and [] clear priority, due date and labels."""
    board = chat_with_operations(
        auth_client,
        board_url,
        fake_ai,
        op("edit_card", card_id="card-1", due_date="2027-02-01"),
        op("edit_card", card_id="card-2", priority="none", labels=[]),
        op("edit_card", card_id="card-3", due_date="", labels=["ux"]),
        op("edit_card", card_id="card-4", priority="high"),
    )["board"]
    cards = board["cards"]
    assert cards["card-1"]["priority"] == "high"  # kept
    assert cards["card-1"]["labels"] == ["strategy"]  # kept
    assert cards["card-1"]["dueDate"] == "2027-02-01"
    assert cards["card-2"]["priority"] is None
    assert cards["card-2"]["labels"] == []
    assert cards["card-3"]["dueDate"] is None
    assert cards["card-3"]["labels"] == ["ux"]
    assert cards["card-4"]["priority"] == "high"


def test_prompt_includes_today(auth_client, board_url, fake_ai):
    from datetime import date

    chat_with_operations(auth_client, board_url, fake_ai)
    assert f"Today is {date.today().isoformat()}." in fake_ai.messages[0]["content"]


def test_history_and_board_passed_to_ai(auth_client, board_url, fake_ai):
    fake_ai.response = AIResponse(reply="ok", operations=[])
    history = [
        {"role": "user", "content": "first"},
        {"role": "assistant", "content": "answer"},
    ]
    auth_client.post(
        f"{board_url}/chat", json={"message": "second", "history": history}
    )
    system, *rest = fake_ai.messages
    assert system["role"] == "system"
    assert to_ai_board(DEFAULT_BOARD).model_dump_json() in system["content"]
    assert rest == [*history, {"role": "user", "content": "second"}]


def test_invalid_history_role_rejected(auth_client, board_url, fake_ai):
    history = [{"role": "system", "content": "x"}]
    assert (
        auth_client.post(
            f"{board_url}/chat", json={"message": "hi", "history": history}
        ).status_code
        == 422
    )


def test_unknown_board_is_404(auth_client, fake_ai):
    response = auth_client.post("/api/boards/999/chat", json={"message": "hi"})
    assert response.status_code == 404


def test_chat_changes_only_its_board(auth_client, board_url, fake_ai):
    other = auth_client.post("/api/boards", json={"name": "Other"}).json()
    other_url = f"/api/boards/{other['id']}"
    fake_ai.response = AIResponse(
        reply="Done",
        operations=[op("create_card", column_id="col-backlog", title="Only here")],
    )
    board = auth_client.post(f"{other_url}/chat", json={"message": "add"}).json()[
        "board"
    ]
    assert [c["title"] for c in board["cards"].values()] == ["Only here"]
    assert auth_client.get(other_url).json() == board
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump(mode="json")


def test_archive_card(auth_client, board_url, fake_ai):
    board = chat_with_operations(
        auth_client, board_url, fake_ai, op("archive_card", card_id="card-1")
    )["board"]
    assert board["cards"]["card-1"]["archived"] is True
    assert "card-1" in board["columns"][0]["cardIds"]  # stays in its column


def test_checklist_operations(auth_client, board_url, fake_ai):
    board = chat_with_operations(
        auth_client,
        board_url,
        fake_ai,
        op("add_checklist_item", card_id="card-1", title=" Draft themes "),
        op("set_checklist_item", card_id="card-5", item_id="item-2", done=True),
        op("set_checklist_item", card_id="card-5", item_id="item-1", done=False),
    )["board"]
    [item] = board["cards"]["card-1"]["checklist"]
    assert item["text"] == "Draft themes"
    assert item["done"] is False
    assert item["id"].startswith("item-")
    assert [i["done"] for i in board["cards"]["card-5"]["checklist"]] == [False, True]


@pytest.mark.parametrize(
    "invalid",
    [
        op("add_checklist_item", card_id="card-1", title=" "),
        op("add_checklist_item", card_id="card-missing", title="x"),
        op("set_checklist_item", card_id="card-5", item_id="item-9", done=True),
        op("set_checklist_item", card_id="card-5", item_id="item-1", done=None),
        op("archive_card", card_id="card-missing"),
    ],
)
def test_invalid_part_18_operations(auth_client, board_url, fake_ai, invalid):
    response = chat_with_operations(auth_client, board_url, fake_ai, invalid)
    assert response["board"] is None
    assert response["reply"] == "Done" + REJECTED_NOTE
