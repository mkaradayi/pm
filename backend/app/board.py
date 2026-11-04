from typing import Annotated

from fastapi import APIRouter, Depends

from app import db
from app.auth import current_user
from app.models import BoardData

router = APIRouter(prefix="/api")

User = Annotated[str, Depends(current_user)]


@router.get("/board")
def read_board(username: User) -> BoardData:
    return db.get_board(username)


@router.put("/board")
def update_board(board: BoardData, username: User) -> BoardData:
    db.save_board(username, board)
    return board
