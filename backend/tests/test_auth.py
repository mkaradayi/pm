from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import auth, db
from app.main import app
from tests.conftest import register


def login(client, username="user", password="password"):
    return client.post("/api/login", json={"username": username, "password": password})


def test_login_success_sets_cookie(client):
    response = login(client)
    assert response.status_code == 200
    assert response.json()["username"] == "user"
    assert "session" in client.cookies


@pytest.mark.parametrize(
    ("username", "password"), [("user", "nope"), ("nobody", "password"), ("", "")]
)
def test_login_rejected(client, username, password):
    response = login(client, username, password)
    assert response.status_code == 401
    assert "session" not in client.cookies


def test_me_without_cookie(client):
    assert client.get("/api/me").status_code == 401


def test_me_with_unknown_cookie(client):
    client.cookies.set("session", "forged")
    assert client.get("/api/me").status_code == 401


def test_me_with_cookie(client):
    login(client)
    response = client.get("/api/me")
    assert response.status_code == 200
    assert response.json()["username"] == "user"


def test_logout_invalidates_session(client):
    login(client)
    token = client.cookies["session"]
    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401
    # The old token no longer works even if replayed
    client.cookies.set("session", token)
    assert client.get("/api/me").status_code == 401


def test_logout_without_session(client):
    assert client.post("/api/logout").status_code == 200


def test_session_survives_restart(client):
    login(client)
    token = client.cookies["session"]
    with TestClient(app) as fresh:
        fresh.cookies.set("session", token)
        assert fresh.get("/api/me").json()["username"] == "user"


def test_expired_session_rejected(client, monkeypatch):
    monkeypatch.setattr(db, "SESSION_LIFETIME", timedelta(seconds=-1))
    login(client)
    assert client.get("/api/me").status_code == 401


def test_password_hashing():
    stored = auth.hash_password("secret-pass")
    assert "secret-pass" not in stored
    assert auth.verify_password("secret-pass", stored)
    assert not auth.verify_password("wrong-pass", stored)
    assert not auth.verify_password("secret-pass", "")
    assert auth.hash_password("secret-pass") != stored  # salted


# Registration


def test_register_signs_in(client):
    response = register(client)
    assert response.status_code == 201
    assert response.json()["username"] == "alice"
    assert client.get("/api/me").json()["username"] == "alice"


def test_registered_user_can_log_in(client):
    register(client)
    client.post("/api/logout")
    assert login(client, "alice", "secret-pass").status_code == 200


def test_register_duplicate_username(client):
    register(client)
    assert register(client, "ALICE").status_code == 409
    assert register(client, "user").status_code == 409


@pytest.mark.parametrize(
    ("username", "password"),
    [
        ("ab", "secret-pass"),  # too short
        ("a" * 33, "secret-pass"),  # too long
        ("has space", "secret-pass"),
        ("alice", "short"),
    ],
)
def test_register_validation(client, username, password):
    assert register(client, username, password).status_code == 422
    assert "session" not in client.cookies


def test_new_user_gets_seeded_board(client):
    register(client)
    boards = client.get("/api/boards").json()
    assert [b["name"] for b in boards] == ["My Board"]
    assert boards[0]["cardCount"] == 8


# Account


def test_change_password(client):
    register(client)
    other = TestClient(app)
    login(other, "alice", "secret-pass")

    response = client.post(
        "/api/account/password",
        json={"currentPassword": "secret-pass", "newPassword": "new-secret"},
    )
    assert response.status_code == 200
    # This session stays, other sessions are signed out
    assert client.get("/api/me").status_code == 200
    assert other.get("/api/me").status_code == 401
    client.post("/api/logout")
    assert login(client, "alice", "secret-pass").status_code == 401
    assert login(client, "alice", "new-secret").status_code == 200


def test_change_password_wrong_current(client):
    register(client)
    response = client.post(
        "/api/account/password",
        json={"currentPassword": "wrong-pass", "newPassword": "new-secret"},
    )
    assert response.status_code == 403
    client.post("/api/logout")
    assert login(client, "alice", "secret-pass").status_code == 200


def test_change_password_too_short(client):
    register(client)
    response = client.post(
        "/api/account/password",
        json={"currentPassword": "secret-pass", "newPassword": "short"},
    )
    assert response.status_code == 422


def test_delete_account(client):
    register(client)
    client.get("/api/boards")
    assert (
        client.post("/api/account/delete", json={"password": "wrong"}).status_code
        == 403
    )
    response = client.post("/api/account/delete", json={"password": "secret-pass"})
    assert response.status_code == 200
    assert client.get("/api/me").status_code == 401
    assert login(client, "alice", "secret-pass").status_code == 401
    # The username is free again
    assert register(client).status_code == 201


def test_account_routes_require_sign_in(client):
    assert (
        client.post(
            "/api/account/password",
            json={"currentPassword": "x", "newPassword": "new-secret"},
        ).status_code
        == 401
    )
    assert client.post("/api/account/delete", json={"password": "x"}).status_code == 401
