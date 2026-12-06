"""Lets the AI read and change a board through a chat message."""

import logging

from pydantic import BaseModel

from app.ai import openrouter
from app.models import BoardData, Card, Column

logger = logging.getLogger("uvicorn.error")

SYSTEM_PROMPT = """You are an assistant inside a Kanban project management app.
You help the user manage their board: create, edit, move and delete cards, and rename columns.

The board is JSON with:
- columns: ordered list of {id, title, cardIds}; cardIds is the top-to-bottom order of cards in that column
- cards: list of {id, title, details}

Rules when you change the board:
- Return the complete updated board in "board", not just the changes.
- Never add, remove, reorder or change the id of columns. You may change column titles.
- Every card must appear in exactly one column's cardIds, and every id in cardIds must be a card.
- Keep existing card ids. New cards get a new unique id like "card-<short random string>".
- Use an empty string for details if the user gives none.

If the user does not ask for a board change, set "board" to null.
Always put a short, friendly answer for the user in "reply".

Current board:
"""

REJECTED_NOTE = "\n\n(The board change could not be applied.)"


# Strict json_schema does not allow dicts with arbitrary keys, so the AI sees cards as a list
class AIBoard(BaseModel):
    columns: list[Column]
    cards: list[Card]


class AIResponse(BaseModel):
    reply: str
    board: AIBoard | None


def to_ai_board(board: BoardData) -> AIBoard:
    return AIBoard(columns=board.columns, cards=list(board.cards.values()))


def from_ai_board(ai_board: AIBoard, current: BoardData) -> BoardData | None:
    """Returns the board, or None if it breaks the board rules."""
    if [c.id for c in ai_board.columns] != [c.id for c in current.columns]:
        return None
    cards = {card.id: card for card in ai_board.cards}
    placed = [card_id for column in ai_board.columns for card_id in column.cardIds]
    if len(cards) != len(ai_board.cards) or sorted(placed) != sorted(cards):
        return None
    return BoardData(columns=ai_board.columns, cards=cards)


def respond(
    board: BoardData, history: list[dict], message: str
) -> tuple[str, BoardData | None]:
    """Returns the AI's reply and the changed board, or None if the board is unchanged or invalid."""
    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT + to_ai_board(board).model_dump_json(),
        },
        *history,
        {"role": "user", "content": message},
    ]
    result = openrouter.ask_structured(messages, AIResponse)

    if result.board is None:
        return result.reply, None
    changed = from_ai_board(result.board, board)
    if changed is None:
        logger.warning("Rejected AI board: %s", result.board.model_dump_json())
        return result.reply + REJECTED_NOTE, None
    return result.reply, changed
