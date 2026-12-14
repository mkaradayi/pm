import pytest

from app import db
from app.seed import DEFAULT_BOARD, EMPTY_BOARD
from tests.conftest import register


def test_requires_sign_in(client):
    assert client.get("/api/boards").status_code == 401
    assert client.post("/api/boards", json={"name": "x"}).status_code == 401
    assert client.get("/api/boards/1").status_code == 401
    assert (
        client.put("/api/boards/1", json=DEFAULT_BOARD.model_dump()).status_code == 401
    )
    assert client.patch("/api/boards/1", json={"name": "x"}).status_code == 401
    assert client.delete("/api/boards/1").status_code == 401


def test_first_list_creates_default_board(auth_client):
    boards = auth_client.get("/api/boards").json()
    assert len(boards) == 1
    assert boards[0]["name"] == "My Board"
    assert boards[0]["cardCount"] == 8
    assert auth_client.get("/api/boards").json() == boards  # not created twice


def test_default_board_contents(auth_client, board_url):
    board = auth_client.get(board_url).json()
    assert board == DEFAULT_BOARD.model_dump()


def test_put_then_get_round_trips(auth_client, board_url):
    board = auth_client.get(board_url).json()
    board["columns"][0]["title"] = "Ideas"
    board["columns"][0]["cardIds"].remove("card-1")
    board["columns"][1]["cardIds"].append("card-1")
    board["cards"]["card-1"]["title"] = "Renamed"

    response = auth_client.put(board_url, json=board)
    assert response.status_code == 200
    assert response.json() == board
    assert auth_client.get(board_url).json() == board


def test_invalid_payload_rejected(auth_client, board_url):
    assert auth_client.put(board_url, json={"columns": "nope"}).status_code == 422
    assert auth_client.put(board_url, json={"cards": {}}).status_code == 422


def test_create_board(auth_client):
    auth_client.get("/api/boards")
    response = auth_client.post("/api/boards", json={"name": "  Launch plan "})
    assert response.status_code == 201
    created = response.json()
    assert created["name"] == "Launch plan"
    assert created["cardCount"] == 0
    assert auth_client.get(f"/api/boards/{created['id']}").json() == (
        EMPTY_BOARD.model_dump()
    )
    names = [b["name"] for b in auth_client.get("/api/boards").json()]
    assert names == ["My Board", "Launch plan"]


@pytest.mark.parametrize("name", ["", "   ", "x" * 61])
def test_board_name_validation(auth_client, board_url, name):
    assert auth_client.post("/api/boards", json={"name": name}).status_code == 422
    assert auth_client.patch(board_url, json={"name": name}).status_code == 422


def test_rename_board(auth_client, board_url):
    response = auth_client.patch(board_url, json={"name": "Roadmap"})
    assert response.status_code == 200
    assert response.json()["name"] == "Roadmap"
    assert auth_client.get("/api/boards").json()[0]["name"] == "Roadmap"


def test_delete_board(auth_client, board_url):
    other = auth_client.post("/api/boards", json={"name": "Temp"}).json()
    assert auth_client.delete(f"/api/boards/{other['id']}").status_code == 204
    assert auth_client.get(f"/api/boards/{other['id']}").status_code == 404
    assert len(auth_client.get("/api/boards").json()) == 1


def test_cannot_delete_only_board(auth_client, board_url):
    assert auth_client.delete(board_url).status_code == 409
    assert auth_client.get(board_url).status_code == 200


def test_unknown_board_is_404(auth_client, board_url):
    assert auth_client.get("/api/boards/999").status_code == 404
    assert (
        auth_client.put("/api/boards/999", json=DEFAULT_BOARD.model_dump()).status_code
        == 404
    )
    assert auth_client.patch("/api/boards/999", json={"name": "x"}).status_code == 404
    assert auth_client.delete("/api/boards/999").status_code == 404


def test_boards_are_isolated_per_user(auth_client, board_url):
    """Another user can neither see nor change the seed user's board."""
    auth_client.post("/api/logout")
    register(auth_client)
    alice_boards = auth_client.get("/api/boards").json()
    assert board_url not in [f"/api/boards/{b['id']}" for b in alice_boards]

    assert auth_client.get(board_url).status_code == 404
    assert auth_client.put(board_url, json=EMPTY_BOARD.model_dump()).status_code == 404
    assert auth_client.patch(board_url, json={"name": "Mine"}).status_code == 404
    assert auth_client.delete(board_url).status_code == 404

    auth_client.post("/api/logout")
    auth_client.post("/api/login", json={"username": "user", "password": "password"})
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump()
    assert auth_client.get("/api/boards").json()[0]["name"] == "My Board"


def test_updated_at_changes_on_save(auth_client, board_url):
    with db.connect() as conn:
        conn.execute("UPDATE boards SET updated_at = '2000-01-01T00:00:00+00:00'")
    auth_client.put(board_url, json=DEFAULT_BOARD.model_dump())
    assert not auth_client.get("/api/boards").json()[0]["updatedAt"].startswith("2000")
