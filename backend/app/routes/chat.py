from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel

from app import db
from app.ai import board_chat
from app.auth import CurrentUser
from app.models import BoardData
from app.routes.boards import get_board_or_404, set_version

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


CHANGED_NOTE = (
    "\n\n(The board changed while I was working, so my change was not applied."
    " Please ask again.)"
)


@router.post("/boards/{board_id}/chat")
def chat(
    board_id: int, request: ChatRequest, user: CurrentUser, response: Response
) -> ChatResponse:
    """The AI's change is saved only if nobody saved the board while it worked."""
    current, version = get_board_or_404(user.id, board_id)
    history = [m.model_dump() for m in request.history]
    reply, board = board_chat.respond(current, history, request.message)
    if board is None:
        return ChatResponse(reply=reply, board=None)
    before = db.latest_revision_id(board_id)
    try:
        new_version = db.save_board(
            user.id, board_id, board, source="ai", expected_version=version
        )
    except db.VersionConflict:
        return ChatResponse(reply=reply + CHANGED_NOTE, board=None)
    set_version(response, new_version)
    return ChatResponse(reply=reply, board=board, undoRevisionId=before)
