import json

import pytest

from app import db
from app.seed import DEFAULT_BOARD, EMPTY_BOARD
from tests.conftest import register


def test_requires_sign_in(client):
    assert client.get("/api/boards").status_code == 401
    assert client.post("/api/boards", json={"name": "x"}).status_code == 401
    assert client.get("/api/boards/1").status_code == 401
    assert (
        client.put(
            "/api/boards/1", json=DEFAULT_BOARD.model_dump(mode="json")
        ).status_code
        == 401
    )
    assert client.patch("/api/boards/1", json={"name": "x"}).status_code == 401
    assert client.delete("/api/boards/1").status_code == 401


def test_create_before_list_keeps_seed_board(client):
    """New users get "My Board" when they sign up, not on the first list."""
    register(client)
    client.post("/api/boards", json={"name": "Second"})
    boards = client.get("/api/boards").json()
    assert [(b["name"], b["cardCount"]) for b in boards] == [
        ("My Board", 8),
        ("Second", 0),
    ]


def test_seed_user_has_default_board(auth_client):
    boards = auth_client.get("/api/boards").json()
    assert len(boards) == 1
    assert boards[0]["name"] == "My Board"
    assert boards[0]["cardCount"] == 8
    assert auth_client.get("/api/boards").json() == boards  # not created twice


def test_default_board_contents(auth_client, board_url):
    board = auth_client.get(board_url).json()
    assert board == DEFAULT_BOARD.model_dump(mode="json")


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
        EMPTY_BOARD.model_dump(mode="json")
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
        auth_client.put(
            "/api/boards/999", json=DEFAULT_BOARD.model_dump(mode="json")
        ).status_code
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
    assert (
        auth_client.put(board_url, json=EMPTY_BOARD.model_dump(mode="json")).status_code
        == 404
    )
    assert auth_client.patch(board_url, json={"name": "Mine"}).status_code == 404
    assert auth_client.delete(board_url).status_code == 404

    auth_client.post("/api/logout")
    auth_client.post("/api/login", json={"username": "user", "password": "password"})
    assert auth_client.get(board_url).json() == DEFAULT_BOARD.model_dump(mode="json")
    assert auth_client.get("/api/boards").json()[0]["name"] == "My Board"


def test_updated_at_changes_on_save(auth_client, board_url):
    with db.connect() as conn:
        conn.execute("UPDATE boards SET updated_at = '2000-01-01T00:00:00+00:00'")
    auth_client.put(board_url, json=DEFAULT_BOARD.model_dump(mode="json"))
    assert not auth_client.get("/api/boards").json()[0]["updatedAt"].startswith("2000")


def test_card_fields_round_trip(auth_client, board_url):
    board = auth_client.get(board_url).json()
    card = board["cards"]["card-8"]
    assert card["priority"] is None and card["dueDate"] is None
    assert card["labels"] == []
    card.update(priority="low", dueDate="2027-05-01", labels=[" ops "])
    saved = auth_client.put(board_url, json=board).json()
    assert saved["cards"]["card-8"]["labels"] == ["ops"]
    assert auth_client.get(board_url).json()["cards"]["card-8"] == {
        **card,
        "labels": ["ops"],
    }


@pytest.mark.parametrize(
    "fields",
    [
        {"priority": "urgent"},
        {"dueDate": "2027-13-01"},
        {"dueDate": "soon"},
        {"labels": [""]},
        {"labels": ["x" * 31]},
        {"labels": [f"l{i}" for i in range(11)]},
    ],
)
def test_invalid_card_fields_rejected(auth_client, board_url, fields):
    board = auth_client.get(board_url).json()
    board["cards"]["card-1"].update(fields)
    assert auth_client.put(board_url, json=board).status_code == 422


def test_cards_saved_before_part_13_get_defaults(auth_client, board_url):
    """Boards stored without the new card fields still load."""
    with db.connect() as conn:
        conn.execute(
            "UPDATE boards SET data = ?",
            (
                json.dumps(
                    {
                        "columns": [
                            {"id": "col-backlog", "title": "Backlog", "cardIds": ["c1"]}
                        ],
                        "cards": {"c1": {"id": "c1", "title": "Old", "details": ""}},
                    }
                ),
            ),
        )
    card = auth_client.get(board_url).json()["cards"]["c1"]
    assert card == {
        "id": "c1",
        "title": "Old",
        "details": "",
        "priority": None,
        "dueDate": None,
        "labels": [],
        "checklist": [],
        "archived": False,
    }


def test_checklist_and_archive_round_trip(auth_client, board_url):
    board = auth_client.get(board_url).json()
    assert board["cards"]["card-5"]["checklist"][0] == {
        "id": "item-1",
        "text": "Spacing scale",
        "done": True,
    }
    board["cards"]["card-1"]["archived"] = True
    board["cards"]["card-1"]["checklist"] = [
        {"id": "a", "text": " Step ", "done": False}
    ]
    saved = auth_client.put(board_url, json=board).json()
    assert saved["cards"]["card-1"]["checklist"][0]["text"] == "Step"
    assert auth_client.get(board_url).json()["cards"]["card-1"]["archived"] is True


@pytest.mark.parametrize(
    "checklist",
    [
        [{"id": "a", "text": "", "done": False}],
        [{"id": "a", "text": "x" * 201, "done": False}],
        [{"id": str(i), "text": "x", "done": False} for i in range(51)],
    ],
)
def test_invalid_checklist_rejected(auth_client, board_url, checklist):
    board = auth_client.get(board_url).json()
    board["cards"]["card-1"]["checklist"] = checklist
    assert auth_client.put(board_url, json=board).status_code == 422


def test_archived_cards_are_not_counted(auth_client, board_url):
    board = auth_client.get(board_url).json()
    board["cards"]["card-1"]["archived"] = True
    auth_client.put(board_url, json=board)
    assert auth_client.get("/api/boards").json()[0]["cardCount"] == 7
    assert auth_client.get(f"{board_url}/revisions").json()[0]["cardCount"] == 7
