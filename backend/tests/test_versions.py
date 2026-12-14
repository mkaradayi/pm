import sqlite3

from fastapi.testclient import TestClient

from app import db
from app.ai import openrouter
from app.ai.board_chat import AIResponse
from app.main import app
from app.routes.chat import CHANGED_NOTE
from app.seed import DEFAULT_BOARD
from tests.test_chat import op

BOARD = DEFAULT_BOARD.model_dump(mode="json")


def etag(response) -> str:
    return response.headers["ETag"]


def put(client, board_url, board=BOARD, if_match=None):
    headers = {"If-Match": if_match} if if_match else {}
    return client.put(board_url, json=board, headers=headers)


def test_get_returns_version(auth_client, board_url):
    assert etag(auth_client.get(board_url)) == '"1"'


def test_save_with_current_version(auth_client, board_url):
    version = etag(auth_client.get(board_url))
    response = put(auth_client, board_url, if_match=version)
    assert response.status_code == 200
    assert etag(response) == '"2"'
    assert etag(auth_client.get(board_url)) == '"2"'
    # The next save builds on the returned version
    assert put(auth_client, board_url, if_match=etag(response)).status_code == 200


def test_stale_save_is_rejected(auth_client, board_url):
    """Two tabs load version 1; the second save is rejected and changes nothing."""
    version = etag(auth_client.get(board_url))
    first = dict(BOARD, columns=[dict(c) for c in BOARD["columns"]])
    first["columns"][0]["title"] = "Tab one"
    assert put(auth_client, board_url, first, version).status_code == 200

    second = dict(BOARD, columns=[dict(c) for c in BOARD["columns"]])
    second["columns"][0]["title"] = "Tab two"
    response = put(auth_client, board_url, second, version)
    assert response.status_code == 412
    assert auth_client.get(board_url).json()["columns"][0]["title"] == "Tab one"


def test_save_without_if_match_is_unconditional(auth_client, board_url):
    put(auth_client, board_url)
    assert put(auth_client, board_url).status_code == 200
    assert etag(auth_client.get(board_url)) == '"3"'


def test_if_match_formats(auth_client, board_url):
    assert put(auth_client, board_url, if_match="1").status_code == 200  # unquoted
    assert put(auth_client, board_url, if_match="nope").status_code == 400


def test_unknown_board_with_if_match_is_404(auth_client):
    assert put(auth_client, "/api/boards/999", if_match='"1"').status_code == 404


def test_merged_user_saves_still_change_the_version(auth_client, board_url):
    """Quick saves share a revision but each gets a new version."""
    first = put(auth_client, board_url, if_match='"1"')
    second = put(auth_client, board_url, if_match=etag(first))
    assert (etag(first), etag(second)) == ('"2"', '"3"')
    assert put(auth_client, board_url, if_match=etag(first)).status_code == 412


def test_restore_returns_version(auth_client, board_url):
    revision = auth_client.get(f"{board_url}/revisions").json()[0]["id"]
    response = auth_client.post(f"{board_url}/revisions/{revision}/restore")
    assert etag(response) == '"2"'


def test_chat_change_returns_version(auth_client, board_url, monkeypatch):
    monkeypatch.setattr(
        openrouter,
        "ask_structured",
        lambda messages, response_format: AIResponse(
            reply="Done",
            operations=[op("rename_column", column_id="col-done", title="Shipped")],
        ),
    )
    response = auth_client.post(f"{board_url}/chat", json={"message": "rename"})
    assert etag(response) == '"2"'


def test_chat_does_not_overwrite_edits_made_while_the_ai_works(
    auth_client, board_url, monkeypatch
):
    """A save that lands while the AI works wins; the AI's change is dropped."""

    def ai_while_user_edits(messages, response_format):
        board = auth_client.get(board_url).json()
        board["columns"][0]["title"] = "Edited meanwhile"
        assert auth_client.put(board_url, json=board).status_code == 200
        return AIResponse(
            reply="Renamed",
            operations=[op("rename_column", column_id="col-done", title="Shipped")],
        )

    monkeypatch.setattr(openrouter, "ask_structured", ai_while_user_edits)
    response = auth_client.post(f"{board_url}/chat", json={"message": "rename"})
    assert response.json() == {
        "reply": "Renamed" + CHANGED_NOTE,
        "board": None,
        "undoRevisionId": None,
    }
    board = auth_client.get(board_url).json()
    assert board["columns"][0]["title"] == "Edited meanwhile"
    assert board["columns"][4]["title"] == "Done"


def test_migrates_v2_database(db_path):
    with TestClient(app):
        pass
    with sqlite3.connect(db_path) as conn:
        conn.execute("ALTER TABLE boards DROP COLUMN version")
        conn.execute("PRAGMA user_version = 2")

    with TestClient(app) as client:
        client.post("/api/login", json={"username": "user", "password": "password"})
        board_url = f"/api/boards/{client.get('/api/boards').json()[0]['id']}"
        assert etag(client.get(board_url)) == '"1"'
        assert put(client, board_url, if_match='"1"').status_code == 200
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("PRAGMA user_version").fetchone()[0] == db.SCHEMA_VERSION
