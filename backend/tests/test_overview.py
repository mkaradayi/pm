from tests.conftest import register


def set_card(client, board_url, card_id, column_id=None, **fields):
    """Updates a card's fields and optionally moves it to the end of a column."""
    board = client.get(board_url).json()
    board["cards"][card_id].update(fields)
    if column_id:
        for column in board["columns"]:
            if card_id in column["cardIds"]:
                column["cardIds"].remove(card_id)
            if column["id"] == column_id:
                column["cardIds"].append(card_id)
    assert client.put(board_url, json=board).status_code == 200


def test_requires_sign_in(client):
    assert client.get("/api/overview").status_code == 401


def test_new_user_overview(auth_client):
    """The seeded board is created on first use, like the board list."""
    overview = auth_client.get("/api/overview").json()
    [board] = overview["boards"]
    assert board["name"] == "My Board"
    assert board["cardCount"] == 8
    assert [(c["title"], c["cardCount"]) for c in board["columns"]] == [
        ("Backlog", 2),
        ("Discovery", 1),
        ("In Progress", 2),
        ("Review", 1),
        ("Done", 2),
    ]
    # The seed board's two due cards, earliest first
    assert [
        (c["cardId"], c["dueDate"], c["columnTitle"]) for c in overview["dueCards"]
    ] == [
        ("card-6", "2026-02-20", "Review"),
        ("card-3", "2026-03-15", "Discovery"),
    ]
    assert overview["dueCards"][0] == {
        "boardId": board["id"],
        "boardName": "My Board",
        "cardId": "card-6",
        "title": "QA micro-interactions",
        "priority": "high",
        "dueDate": "2026-02-20",
        "columnTitle": "Review",
    }


def test_due_cards_across_boards(auth_client, board_url):
    second = auth_client.post("/api/boards", json={"name": "Second"}).json()
    second_url = f"/api/boards/{second['id']}"
    board = auth_client.get(second_url).json()
    board["cards"]["x"] = {
        "id": "x",
        "title": "Early",
        "details": "",
        "dueDate": "2026-01-01",
    }
    board["columns"][0]["cardIds"].append("x")
    auth_client.put(second_url, json=board)

    overview = auth_client.get("/api/overview").json()
    assert [b["name"] for b in overview["boards"]] == ["My Board", "Second"]
    assert overview["boards"][1]["columns"][0]["cardCount"] == 1
    first = overview["dueCards"][0]
    assert (first["boardName"], first["title"]) == ("Second", "Early")
    assert len(overview["dueCards"]) == 3


def test_done_cards_are_not_due(auth_client, board_url):
    set_card(auth_client, board_url, "card-6", column_id="col-done")
    set_card(auth_client, board_url, "card-3", dueDate=None)
    assert auth_client.get("/api/overview").json()["dueCards"] == []


def test_renamed_column_title_is_used(auth_client, board_url):
    board = auth_client.get(board_url).json()
    board["columns"][3]["title"] = "QA"
    auth_client.put(board_url, json=board)
    overview = auth_client.get("/api/overview").json()
    assert overview["boards"][0]["columns"][3]["title"] == "QA"
    assert overview["dueCards"][0]["columnTitle"] == "QA"


def test_only_own_boards(auth_client, board_url):
    auth_client.post("/api/logout")
    register(auth_client)
    overview = auth_client.get("/api/overview").json()
    assert [b["name"] for b in overview["boards"]] == ["My Board"]
    assert board_url not in [f"/api/boards/{b['id']}" for b in overview["boards"]]


def test_archived_cards_are_left_out(auth_client, board_url):
    set_card(auth_client, board_url, "card-6", archived=True)
    set_card(auth_client, board_url, "card-1", archived=True)
    overview = auth_client.get("/api/overview").json()
    board = overview["boards"][0]
    assert board["cardCount"] == 6
    assert [c["cardCount"] for c in board["columns"]] == [1, 1, 2, 0, 2]
    assert [c["cardId"] for c in overview["dueCards"]] == ["card-3"]
