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
    client.post("/api/login", json={"username": "user", "password": "password"})
    return client
