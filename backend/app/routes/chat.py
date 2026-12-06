from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from app import db
from app.ai import board_chat
from app.auth import CurrentUser
from app.models import BoardData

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


@router.post("/chat")
def chat(request: ChatRequest, username: CurrentUser) -> ChatResponse:
    history = [m.model_dump() for m in request.history]
    reply, board = board_chat.respond(db.get_board(username), history, request.message)
    if board is not None:
        db.save_board(username, board)
    return ChatResponse(reply=reply, board=board)
