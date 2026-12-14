from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Response
from pydantic import BaseModel, StringConstraints

from app import db
from app.auth import CurrentUser
from app.models import BoardData, BoardSummary, RevisionSummary

router = APIRouter(prefix="/boards")

BoardName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)
]


class BoardNameRequest(BaseModel):
    name: BoardName


def not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="Board not found")


def get_board_or_404(user_id: int, board_id: int) -> tuple[BoardData, int]:
    """The board and its version."""
    found = db.get_board(user_id, board_id)
    if found is None:
        raise not_found()
    return found


# Responses that return a board carry its version as the ETag; saves send it
# back in If-Match and get 412 if the board changed since (another tab, the AI).


def set_version(response: Response, version: int):
    response.headers["ETag"] = f'"{version}"'


def parse_if_match(value: str | None) -> int | None:
    if value is None:
        return None
    try:
        return int(value.strip().strip('"'))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid If-Match") from None


def changed_elsewhere() -> HTTPException:
    return HTTPException(
        status_code=412, detail="The board was changed elsewhere; reload it"
    )


@router.get("")
def list_boards(user: CurrentUser) -> list[BoardSummary]:
    return db.list_boards(user.id)


@router.post("", status_code=201)
def create_board(body: BoardNameRequest, user: CurrentUser) -> BoardSummary:
    return db.create_board(user.id, body.name)


@router.get("/{board_id}")
def read_board(board_id: int, user: CurrentUser, response: Response) -> BoardData:
    board, version = get_board_or_404(user.id, board_id)
    set_version(response, version)
    return board


@router.put("/{board_id}")
def update_board(
    board_id: int,
    board: BoardData,
    user: CurrentUser,
    response: Response,
    if_match: Annotated[str | None, Header()] = None,
) -> BoardData:
    """Replaces the board. Without If-Match the save is unconditional."""
    try:
        version = db.save_board(
            user.id, board_id, board, expected_version=parse_if_match(if_match)
        )
    except db.VersionConflict:
        raise changed_elsewhere() from None
    if version is None:
        raise not_found()
    set_version(response, version)
    return board


@router.patch("/{board_id}")
def rename_board(
    board_id: int, body: BoardNameRequest, user: CurrentUser
) -> BoardSummary:
    summary = db.rename_board(user.id, board_id, body.name)
    if summary is None:
        raise not_found()
    return summary


@router.delete("/{board_id}", status_code=204)
def delete_board(board_id: int, user: CurrentUser):
    get_board_or_404(user.id, board_id)
    if db.count_boards(user.id) == 1:
        raise HTTPException(status_code=409, detail="Cannot delete your only board")
    db.delete_board(user.id, board_id)
    return Response(status_code=204)


@router.get("/{board_id}/revisions")
def list_revisions(board_id: int, user: CurrentUser) -> list[RevisionSummary]:
    get_board_or_404(user.id, board_id)
    return db.list_revisions(user.id, board_id)


@router.post("/{board_id}/revisions/{revision_id}/restore")
def restore_revision(
    board_id: int, revision_id: int, user: CurrentUser, response: Response
) -> BoardData:
    """Saves the revision's state as the board's current state (a new revision)."""
    board = db.get_revision(user.id, board_id, revision_id)
    if board is None:
        raise HTTPException(status_code=404, detail="Revision not found")
    set_version(response, db.save_board(user.id, board_id, board, source="restore"))
    return board
