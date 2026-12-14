import sqlite3
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import db
from app.ai import openrouter
from app.ai.board_chat import AIResponse, Operation
from app.main import app
from app.seed import DEFAULT_BOARD
from tests.conftest import register


@pytest.fixture
def no_merge(monkeypatch):
    """Every user save makes its own revision."""
    monkeypatch.setattr(db, "REVISION_MERGE_WINDOW", timedelta(seconds=-1))


def revisions(client, board_url):
    response = client.get(f"{board_url}/revisions")
    assert response.status_code == 200
    return response.json()


def rename_first_column(client, board_url, title):
    board = client.get(board_url).json()
    board["columns"][0]["title"] = title
    assert client.put(board_url, json=board).status_code == 200
    return board


def test_requires_sign_in(client):
    assert client.get("/api/boards/1/revisions").status_code == 401
    assert client.post("/api/boards/1/revisions/1/restore").status_code == 401


def test_new_boards_have_a_create_revision(auth_client, board_url):
    [revision] = revisions(auth_client, board_url)
    assert revision["source"] == "create"
    assert revision["cardCount"] == 8

    created = auth_client.post("/api/boards", json={"name": "Empty"}).json()
    [revision] = revisions(auth_client, f"/api/boards/{created['id']}")
    assert (revision["source"], revision["cardCount"]) == ("create", 0)


def test_each_save_adds_a_revision(auth_client, board_url, no_merge):
    rename_first_column(auth_client, board_url, "One")
    rename_first_column(auth_client, board_url, "Two")
    listed = revisions(auth_client, board_url)
    assert [r["source"] for r in listed] == ["user", "user", "create"]
    assert listed[0]["id"] > listed[1]["id"]  # newest first


def test_quick_user_saves_merge(auth_client, board_url):
    for title in ["B", "Ba", "Bac"]:
        rename_first_column(auth_client, board_url, title)
    listed = revisions(auth_client, board_url)
    assert [r["source"] for r in listed] == ["user", "create"]
    restored = auth_client.post(
        f"{board_url}/revisions/{listed[0]['id']}/restore"
    ).json()
    assert (
        restored["columns"][0]["title"] == "Bac"
    )  # the merged revision holds the latest


def test_old_revisions_are_pruned(auth_client, board_url, no_merge, monkeypatch):
    monkeypatch.setattr(db, "MAX_REVISIONS", 3)
    for i in range(5):
        rename_first_column(auth_client, board_url, f"T{i}")
    listed = revisions(auth_client, board_url)
    assert len(listed) == 3
    assert all(r["source"] == "user" for r in listed)


def test_restore(auth_client, board_url, no_merge):
    first = revisions(auth_client, board_url)[0]["id"]
    rename_first_column(auth_client, board_url, "Changed")

    response = auth_client.post(f"{board_url}/revisions/{first}/restore")
    assert response.status_code == 200
    assert response.json() == DEFAULT_BOARD.model_dump(mode="json")
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump(mode="json")
    # Restoring is itself a revision, so it can be undone too
    assert [r["source"] for r in revisions(auth_client, board_url)] == [
        "restore",
        "user",
        "create",
    ]


def test_user_save_after_restore_is_a_new_revision(auth_client, board_url):
    first = revisions(auth_client, board_url)[0]["id"]
    auth_client.post(f"{board_url}/revisions/{first}/restore")
    rename_first_column(auth_client, board_url, "After")
    assert [r["source"] for r in revisions(auth_client, board_url)] == [
        "user",
        "restore",
        "create",
    ]


def test_unknown_revision_or_board(auth_client, board_url):
    other = auth_client.post("/api/boards", json={"name": "Other"}).json()
    other_revision = revisions(auth_client, f"/api/boards/{other['id']}")[0]["id"]
    # A revision of another board cannot be restored onto this one
    assert (
        auth_client.post(f"{board_url}/revisions/{other_revision}/restore").status_code
        == 404
    )
    assert auth_client.post(f"{board_url}/revisions/9999/restore").status_code == 404
    assert auth_client.get("/api/boards/9999/revisions").status_code == 404


def test_revisions_are_private(auth_client, board_url):
    first = revisions(auth_client, board_url)[0]["id"]
    auth_client.post("/api/logout")
    register(auth_client)
    assert auth_client.get(f"{board_url}/revisions").status_code == 404
    assert auth_client.post(f"{board_url}/revisions/{first}/restore").status_code == 404


def test_ai_change_can_be_undone(auth_client, board_url, monkeypatch):
    rename_first_column(auth_client, board_url, "Before AI")
    before = auth_client.get(board_url).json()
    monkeypatch.setattr(
        openrouter,
        "ask_structured",
        lambda messages, response_format: AIResponse(
            reply="Deleted",
            operations=[
                Operation(
                    type="delete_card",
                    card_id="card-1",
                    column_id=None,
                    title=None,
                    details=None,
                    position=None,
                    priority=None,
                    due_date=None,
                    labels=None,
                )
            ],
        ),
    )
    response = auth_client.post(f"{board_url}/chat", json={"message": "delete"}).json()
    assert "card-1" not in response["board"]["cards"]
    assert revisions(auth_client, board_url)[0]["source"] == "ai"

    undone = auth_client.post(
        f"{board_url}/revisions/{response['undoRevisionId']}/restore"
    ).json()
    assert undone == before
    assert auth_client.get(board_url).json() == before


def test_deleting_a_board_deletes_its_revisions(auth_client, board_url, db_path):
    other = auth_client.post("/api/boards", json={"name": "Temp"}).json()
    auth_client.delete(f"/api/boards/{other['id']}")
    with sqlite3.connect(db_path) as conn:
        count = conn.execute(
            "SELECT COUNT(*) FROM board_revisions WHERE board_id = ?", (other["id"],)
        ).fetchone()[0]
    assert count == 0


def test_migrates_v1_database(db_path):
    """A version 1 database gets the revisions table and a revision per board."""
    with TestClient(app):
        pass
    with sqlite3.connect(db_path) as conn:
        conn.execute("DROP TABLE board_revisions")
        conn.execute("ALTER TABLE boards DROP COLUMN version")
        conn.execute("PRAGMA user_version = 1")

    with TestClient(app) as client:
        client.post("/api/login", json={"username": "user", "password": "password"})
        board_id = client.get("/api/boards").json()[0]["id"]
        listed = revisions(client, f"/api/boards/{board_id}")
        assert [(r["source"], r["cardCount"]) for r in listed] == [("create", 8)]
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("PRAGMA user_version").fetchone()[0] == db.SCHEMA_VERSION
