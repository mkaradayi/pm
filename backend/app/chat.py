import logging
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app import ai, db
from app.auth import current_user
from app.models import BoardData, Card, Column

router = APIRouter(prefix="/api")
logger = logging.getLogger("uvicorn.error")

User = Annotated[str, Depends(current_user)]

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


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []


class ChatResponse(BaseModel):
    reply: str
    board: BoardData | None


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


@router.post("/chat")
def chat(request: ChatRequest, username: User) -> ChatResponse:
    current = db.get_board(username)
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT + to_ai_board(current).model_dump_json()},
        *(m.model_dump() for m in request.history),
        {"role": "user", "content": request.message},
    ]
    result = ai.ask_structured(messages, AIResponse)

    if result.board is None:
        return ChatResponse(reply=result.reply, board=None)
    board = from_ai_board(result.board, current)
    if board is None:
        logger.warning("Rejected AI board: %s", result.board.model_dump_json())
        return ChatResponse(reply=result.reply + REJECTED_NOTE, board=None)
    db.save_board(username, board)
    return ChatResponse(reply=result.reply, board=board)
