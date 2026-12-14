from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from app import db
from app.ai import board_chat
from app.auth import CurrentUser
from app.models import BoardData
from app.routes.boards import get_board_or_404

router = APIRouter()


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []


class ChatResponse(BaseModel):
    reply: str
    board: BoardData | None
    # Restoring this revision undoes the AI's change; null when nothing changed
    undoRevisionId: int | None = None


@router.post("/boards/{board_id}/chat")
def chat(board_id: int, request: ChatRequest, user: CurrentUser) -> ChatResponse:
    current = get_board_or_404(user.id, board_id)
    history = [m.model_dump() for m in request.history]
    reply, board = board_chat.respond(current, history, request.message)
    if board is None:
        return ChatResponse(reply=reply, board=None)
    before = db.latest_revision_id(board_id)
    db.save_board(user.id, board_id, board, source="ai")
    return ChatResponse(reply=reply, board=board, undoRevisionId=before)
