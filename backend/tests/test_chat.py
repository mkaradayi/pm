import pytest

from app.ai import openrouter
from app.ai.board_chat import REJECTED_NOTE, AIResponse, to_ai_board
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


def ai_board_with_new_card():
    board = to_ai_board(DEFAULT_BOARD).model_dump()
    board["cards"].append({"id": "card-new", "title": "Test", "details": ""})
    board["columns"][0]["cardIds"].append("card-new")
    return board


def test_requires_sign_in(client):
    assert client.post("/api/chat", json={"message": "hi"}).status_code == 401


def test_reply_only_leaves_board_untouched(auth_client, fake_ai):
    fake_ai.response = AIResponse(reply="Hello", board=None)
    response = auth_client.post("/api/chat", json={"message": "hi"})
    assert response.json() == {"reply": "Hello", "board": None}
    assert auth_client.get("/api/board").json() == DEFAULT_BOARD.model_dump()


def test_reply_with_board_saves_it(auth_client, fake_ai):
    fake_ai.response = AIResponse.model_validate(
        {"reply": "Added", "board": ai_board_with_new_card()}
    )
    response = auth_client.post("/api/chat", json={"message": "add a card"}).json()
    assert response["reply"] == "Added"
    assert response["board"]["cards"]["card-new"]["title"] == "Test"
    assert response["board"]["columns"][0]["cardIds"][-1] == "card-new"
    assert auth_client.get("/api/board").json() == response["board"]


def break_column_ids(board):
    board["columns"][0]["id"] = "col-other"


def break_missing_card(board):
    board["columns"][0]["cardIds"].append("card-missing")


def break_unplaced_card(board):
    board["columns"][0]["cardIds"].remove("card-new")


def break_card_in_two_columns(board):
    board["columns"][1]["cardIds"].append("card-new")


def break_duplicate_card(board):
    board["cards"].append(board["cards"][0])


@pytest.mark.parametrize(
    "breaker",
    [
        break_column_ids,
        break_missing_card,
        break_unplaced_card,
        break_card_in_two_columns,
        break_duplicate_card,
    ],
)
def test_invalid_board_not_saved(auth_client, fake_ai, breaker):
    board = ai_board_with_new_card()
    breaker(board)
    fake_ai.response = AIResponse.model_validate({"reply": "Done", "board": board})
    response = auth_client.post("/api/chat", json={"message": "add a card"})
    assert response.json() == {"reply": "Done" + REJECTED_NOTE, "board": None}
    assert auth_client.get("/api/board").json() == DEFAULT_BOARD.model_dump()


def test_history_and_board_passed_to_ai(auth_client, fake_ai):
    fake_ai.response = AIResponse(reply="ok", board=None)
    history = [
        {"role": "user", "content": "first"},
        {"role": "assistant", "content": "answer"},
    ]
    auth_client.post("/api/chat", json={"message": "second", "history": history})
    system, *rest = fake_ai.messages
    assert system["role"] == "system"
    assert to_ai_board(DEFAULT_BOARD).model_dump_json() in system["content"]
    assert rest == [*history, {"role": "user", "content": "second"}]


def test_invalid_history_role_rejected(auth_client, fake_ai):
    history = [{"role": "system", "content": "x"}]
    assert (
        auth_client.post(
            "/api/chat", json={"message": "hi", "history": history}
        ).status_code
        == 422
    )
