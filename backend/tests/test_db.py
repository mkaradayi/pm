import sqlite3

from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.seed import DEFAULT_BOARD

V0_SCHEMA = """
CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE);
CREATE TABLE boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data TEXT NOT NULL
);
"""


def login(client):
    return client.post("/api/login", json={"username": "user", "password": "password"})


def test_creates_db_when_missing(db_path):
    assert not db_path.exists()
    with TestClient(app):
        pass
    assert db_path.exists()
    with sqlite3.connect(db_path) as conn:
        users = conn.execute("SELECT username FROM users").fetchall()
        version = conn.execute("PRAGMA user_version").fetchone()[0]
    assert users == [("user",)]
    assert version == db.SCHEMA_VERSION


def test_startup_is_idempotent(db_path):
    with TestClient(app) as client:
        login(client)
        client.get("/api/boards")
    with TestClient(app) as client:
        assert login(client).status_code == 200
        assert len(client.get("/api/boards").json()) == 1


def test_migrates_v0_database(db_path):
    """A database from Parts 5-10 keeps its board and the seed user can sign in."""
    db_path.parent.mkdir(parents=True)
    board = DEFAULT_BOARD.model_copy(deep=True)
    board.columns[0].title = "Kept"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(V0_SCHEMA)
        conn.execute("INSERT INTO users (username) VALUES ('user')")
        conn.execute(
            "INSERT INTO boards (user_id, data) VALUES (1, ?)",
            (board.model_dump_json(),),
        )

    with TestClient(app) as client:
        assert login(client).status_code == 200
        boards = client.get("/api/boards").json()
        assert [b["name"] for b in boards] == ["My Board"]
        assert client.get(f"/api/boards/{boards[0]['id']}").json() == board.model_dump(
            mode="json"
        )
        # One user can now have several boards
        assert client.post("/api/boards", json={"name": "Second"}).status_code == 201

    with sqlite3.connect(db_path) as conn:
        tables = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
    assert tables == {"users", "sessions", "boards", "board_revisions"}


def test_migrated_user_without_board_gets_one(db_path):
    """Version 0 created boards on first read, so a user may have none."""
    db_path.parent.mkdir(parents=True)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(V0_SCHEMA)
        conn.execute("INSERT INTO users (username) VALUES ('user')")

    with TestClient(app) as client:
        login(client)
        boards = client.get("/api/boards").json()
        assert [(b["name"], b["cardCount"]) for b in boards] == [("My Board", 8)]


def test_deleting_user_cascades(client):
    user = db.create_user("bob", "hash")
    db.create_board(user.id, "Board")
    db.create_session("token", user.id)
    db.delete_user(user.id)
    assert db.get_session_user("token") is None
    with db.connect() as conn:
        assert (
            conn.execute(
                "SELECT COUNT(*) FROM boards WHERE user_id = ?", (user.id,)
            ).fetchone()[0]
            == 0
        )


def test_default_board_is_not_mutated_by_saves(auth_client, board_url):
    board = DEFAULT_BOARD.model_dump(mode="json")
    board["columns"][0]["title"] = "Changed"
    auth_client.put(board_url, json=board)
    assert DEFAULT_BOARD.columns[0].title == "Backlog"
