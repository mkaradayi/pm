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


def op(type, card_id=None, column_id=None, title=None, details=None, position=None):
    return Operation(
        type=type,
        card_id=card_id,
        column_id=column_id,
        title=title,
        details=details,
        position=position,
    )


def chat_with_operations(auth_client, board_url, fake_ai, *operations):
    fake_ai.response = AIResponse(reply="Done", operations=list(operations))
    return auth_client.post(f"{board_url}/chat", json={"message": "change it"}).json()


def test_requires_sign_in(client):
    assert client.post("/api/boards/1/chat", json={"message": "hi"}).status_code == 401


def test_reply_only_leaves_board_untouched(auth_client, board_url, fake_ai):
    response = chat_with_operations(auth_client, board_url, fake_ai)
    assert response == {"reply": "Done", "board": None}
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump()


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
    assert board["cards"][new_id] == {"id": new_id, "title": "New", "details": ""}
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
    assert response == {"reply": "Done" + REJECTED_NOTE, "board": None}
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump()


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
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump()
