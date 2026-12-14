import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(autouse=True)
def db_path(tmp_path, monkeypatch):
    path = tmp_path / "nested" / "pm.db"
    monkeypatch.setenv("PM_DB_PATH", str(path))
    return path


@pytest.fixture
def client():
    with TestClient(app) as client:  # runs lifespan, which creates the DB
        yield client


@pytest.fixture
def auth_client(client):
    """Signed in as the seed user."""
    client.post("/api/login", json={"username": "user", "password": "password"})
    return client


@pytest.fixture
def board_url(auth_client):
    """URL of the seed user's first board (the seeded default board)."""
    board_id = auth_client.get("/api/boards").json()[0]["id"]
    return f"/api/boards/{board_id}"


def register(client, username="alice", password="secret-pass"):
    return client.post(
        "/api/register", json={"username": username, "password": password}
    )
