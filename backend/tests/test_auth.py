def login(client):
    return client.post("/api/login", json={"username": "user", "password": "password"})


def test_login_success_sets_cookie(client):
    response = login(client)
    assert response.status_code == 200
    assert response.json() == {"username": "user"}
    assert "session" in client.cookies


def test_login_wrong_password(client):
    response = client.post("/api/login", json={"username": "user", "password": "nope"})
    assert response.status_code == 401
    assert "session" not in client.cookies


def test_me_without_cookie(client):
    assert client.get("/api/me").status_code == 401


def test_me_with_cookie(client):
    login(client)
    response = client.get("/api/me")
    assert response.status_code == 200
    assert response.json() == {"username": "user"}


def test_logout_invalidates_session(client):
    login(client)
    token = client.cookies["session"]
    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401
    # The old token no longer works even if replayed
    client.cookies.set("session", token)
    assert client.get("/api/me").status_code == 401
