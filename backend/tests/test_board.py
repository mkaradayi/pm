import sqlite3

from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.models import BoardData
from app.seed import DEFAULT_BOARD


def test_creates_db_when_missing(db_path):
    assert not db_path.exists()
    with TestClient(app):
        pass
    assert db_path.exists()
    with sqlite3.connect(db_path) as conn:
        users = conn.execute("SELECT username FROM users").fetchall()
    assert users == [("user",)]


def test_requires_sign_in(client):
    assert client.get("/api/board").status_code == 401
    assert client.put("/api/board", json=DEFAULT_BOARD.model_dump()).status_code == 401


def test_returns_default_board_on_first_read(auth_client):
    response = auth_client.get("/api/board")
    assert response.status_code == 200
    board = response.json()
    assert [c["id"] for c in board["columns"]] == [
        "col-backlog",
        "col-discovery",
        "col-progress",
        "col-review",
        "col-done",
    ]
    assert len(board["cards"]) == 8


def test_put_then_get_round_trips(auth_client):
    board = auth_client.get("/api/board").json()
    board["columns"][0]["title"] = "Ideas"
    board["columns"][0]["cardIds"].remove("card-1")
    board["columns"][1]["cardIds"].append("card-1")
    board["cards"]["card-1"]["title"] = "Renamed"

    response = auth_client.put("/api/board", json=board)
    assert response.status_code == 200
    assert response.json() == board
    assert auth_client.get("/api/board").json() == board


def test_board_persists_across_restarts(auth_client):
    board = auth_client.get("/api/board").json()
    board["columns"][0]["title"] = "Persisted"
    auth_client.put("/api/board", json=board)

    with TestClient(app) as fresh:
        fresh.post("/api/login", json={"username": "user", "password": "password"})
        assert fresh.get("/api/board").json()["columns"][0]["title"] == "Persisted"


def test_invalid_payload_rejected(auth_client):
    assert auth_client.put("/api/board", json={"columns": "nope"}).status_code == 422
    assert auth_client.put("/api/board", json={"cards": {}}).status_code == 422


def test_boards_are_isolated_per_user(client, db_path):
    with sqlite3.connect(db_path) as conn:
        conn.execute("INSERT INTO users (username) VALUES ('other')")

    other_board = DEFAULT_BOARD.model_copy(deep=True)
    other_board.columns[0].title = "Other's backlog"
    db.save_board("other", other_board)

    assert db.get_board("user").columns[0].title == "Backlog"
    assert db.get_board("other").columns[0].title == "Other's backlog"


def test_default_board_is_not_mutated_by_saves(client):
    board = BoardData.model_validate(db.get_board("user").model_dump())
    board.columns[0].title = "Changed"
    db.save_board("user", board)
    assert DEFAULT_BOARD.columns[0].title == "Backlog"
