"""Live OpenRouter tests. Skipped when OPENROUTER_API_KEY is not available."""

import os
from pathlib import Path

import pytest
from dotenv import load_dotenv

from app.ai.openrouter import ask

load_dotenv(Path(__file__).parents[2] / ".env")

pytestmark = pytest.mark.skipif(
    not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY not set"
)


def test_two_plus_two():
    reply = ask(
        [{"role": "user", "content": "What is 2+2? Reply with just the number."}]
    )
    assert "4" in reply


def test_chat_adds_card(auth_client, board_url):
    response = auth_client.post(
        f"{board_url}/chat", json={"message": "Add a card called Test to Backlog"}
    )
    board = response.json()["board"]
    assert board is not None, response.json()
    backlog = board["columns"][0]
    assert any(
        board["cards"][card_id]["title"] == "Test" for card_id in backlog["cardIds"]
    )


def test_chat_moves_card(auth_client, board_url):
    response = auth_client.post(
        f"{board_url}/chat",
        json={"message": "Move the card Align roadmap themes to Review"},
    )
    board = response.json()["board"]
    assert board is not None, response.json()
    review = next(column for column in board["columns"] if column["id"] == "col-review")
    assert "card-1" in review["cardIds"]


def test_chat_sets_card_fields(auth_client, board_url):
    response = auth_client.post(
        f"{board_url}/chat",
        json={
            "message": "Set the priority of Refine status language to high, "
            "its due date to 2027-01-15 and add the label copy"
        },
    )
    board = response.json()["board"]
    assert board is not None, response.json()
    card = board["cards"]["card-4"]
    assert card["priority"] == "high", card
    assert card["dueDate"] == "2027-01-15", card
    assert "copy" in card["labels"], card


def test_chat_checklist_and_archive(auth_client, board_url):
    response = auth_client.post(
        f"{board_url}/chat",
        json={
            "message": 'Add the checklist item "Write summary" to Align roadmap themes, '
            "tick Type hierarchy on Design card layout, and archive QA micro-interactions"
        },
    )
    board = response.json()["board"]
    assert board is not None, response.json()
    cards = board["cards"]
    assert [i["text"] for i in cards["card-1"]["checklist"]] == ["Write summary"], cards
    assert all(i["done"] for i in cards["card-5"]["checklist"]), cards["card-5"]
    assert cards["card-6"]["archived"] is True, cards["card-6"]
