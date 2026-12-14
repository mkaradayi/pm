"""Lets the AI read and change a board through a chat message.

The AI sees the whole board but answers with a list of operations, which the
backend applies. Rewriting the whole board made the model abbreviate or garble
cards it was not changing.
"""

import logging
import secrets
from typing import Literal

from pydantic import BaseModel

from app.ai import openrouter
from app.models import BoardData, Card, Column

logger = logging.getLogger("uvicorn.error")

SYSTEM_PROMPT = """You are an assistant inside a Kanban project management app.
You help the user manage their board: create, edit, move and delete cards, and rename columns.

The board is JSON with:
- columns: ordered list of {id, title, cardIds}; cardIds is the top-to-bottom order of cards in that column
- cards: list of {id, title, details}

To change the board, return a list of operations in "operations", applied in order.
Every operation has all fields; set the ones an operation does not use to null.
- create_card: column_id, title, details (null for none), position
- edit_card: card_id, title and/or details (null keeps the current value)
- move_card: card_id, column_id (target column), position
- delete_card: card_id
- rename_column: column_id, title
position is the 0-based index in the target column; null means the end of the column.
Use ids exactly as they appear in the board. Column ids never change.

If the user does not ask for a board change, return an empty list.
Always put a short, friendly answer for the user in "reply", in the user's language.

Current board:
"""

REJECTED_NOTE = "\n\n(The board change could not be applied.)"


class Operation(BaseModel):
    type: Literal[
        "create_card", "edit_card", "move_card", "delete_card", "rename_column"
    ]
    card_id: str | None
    column_id: str | None
    title: str | None
    details: str | None
    position: int | None


class AIResponse(BaseModel):
    reply: str
    operations: list[Operation]


# Strict json_schema does not allow dicts with arbitrary keys, so the AI sees cards as a list
class AIBoard(BaseModel):
    columns: list[Column]
    cards: list[Card]


def to_ai_board(board: BoardData) -> AIBoard:
    return AIBoard(columns=board.columns, cards=list(board.cards.values()))


class InvalidOperation(Exception):
    pass


def apply_operations(board: BoardData, operations: list[Operation]) -> BoardData:
    """Returns a new board with the operations applied; raises InvalidOperation."""
    board = board.model_copy(deep=True)
    columns = {column.id: column for column in board.columns}

    def column_of(card_id: str) -> Column:
        if card_id not in board.cards:
            raise InvalidOperation(f"unknown card {card_id!r}")
        return next(c for c in board.columns if card_id in c.cardIds)

    def target(column_id: str | None) -> Column:
        if column_id not in columns:
            raise InvalidOperation(f"unknown column {column_id!r}")
        return columns[column_id]

    def insert(column: Column, card_id: str, position: int | None) -> None:
        if position is None:
            column.cardIds.append(card_id)
        else:
            column.cardIds.insert(max(position, 0), card_id)

    def title(value: str | None) -> str:
        if not value or not value.strip():
            raise InvalidOperation("missing title")
        return value.strip()

    for op in operations:
        match op.type:
            case "create_card":
                column = target(op.column_id)
                card_id = f"card-{secrets.token_hex(6)}"
                board.cards[card_id] = Card(
                    id=card_id, title=title(op.title), details=op.details or ""
                )
                insert(column, card_id, op.position)
            case "edit_card":
                column_of(op.card_id)
                card = board.cards[op.card_id]
                if op.title is not None:
                    card.title = title(op.title)
                if op.details is not None:
                    card.details = op.details
            case "move_card":
                column_of(op.card_id).cardIds.remove(op.card_id)
                insert(target(op.column_id), op.card_id, op.position)
            case "delete_card":
                column_of(op.card_id).cardIds.remove(op.card_id)
                del board.cards[op.card_id]
            case "rename_column":
                target(op.column_id).title = title(op.title)
    return board


def respond(
    board: BoardData, history: list[dict], message: str
) -> tuple[str, BoardData | None]:
    """Returns the AI's reply and the changed board, or None if nothing changed or an operation is invalid."""
    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT + to_ai_board(board).model_dump_json(),
        },
        *history,
        {"role": "user", "content": message},
    ]
    result = openrouter.ask_structured(messages, AIResponse)

    if not result.operations:
        return result.reply, None
    try:
        return result.reply, apply_operations(board, result.operations)
    except InvalidOperation as error:
        logger.warning(
            "Rejected AI operations (%s): %s",
            error,
            [op.model_dump() for op in result.operations],
        )
        return result.reply + REJECTED_NOTE, None
