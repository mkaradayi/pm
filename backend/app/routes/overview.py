from datetime import date

from fastapi import APIRouter
from pydantic import BaseModel

from app import db
from app.auth import CurrentUser
from app.models import Priority
from app.seed import DONE_COLUMN_ID

router = APIRouter()


class ColumnCount(BaseModel):
    id: str
    title: str
    cardCount: int


class BoardOverview(BaseModel):
    id: int
    name: str
    updatedAt: str
    cardCount: int
    columns: list[ColumnCount]


class DueCard(BaseModel):
    boardId: int
    boardName: str
    cardId: str
    title: str
    priority: Priority | None
    dueDate: date
    columnTitle: str


class Overview(BaseModel):
    boards: list[BoardOverview]
    # Cards with a due date outside the Done column, earliest first
    dueCards: list[DueCard]


@router.get("/overview")
def overview(user: CurrentUser) -> Overview:
    boards = []
    due_cards = []
    for summary, board in db.list_boards_with_data(user.id):
        boards.append(
            BoardOverview(
                id=summary.id,
                name=summary.name,
                updatedAt=summary.updatedAt,
                cardCount=summary.cardCount,
                columns=[
                    ColumnCount(
                        id=c.id,
                        title=c.title,
                        cardCount=sum(
                            not board.cards[card_id].archived for card_id in c.cardIds
                        ),
                    )
                    for c in board.columns
                ],
            )
        )
        for column in board.columns:
            if column.id == DONE_COLUMN_ID:
                continue
            for card_id in column.cardIds:
                card = board.cards[card_id]
                if card.dueDate and not card.archived:
                    due_cards.append(
                        DueCard(
                            boardId=summary.id,
                            boardName=summary.name,
                            cardId=card.id,
                            title=card.title,
                            priority=card.priority,
                            dueDate=card.dueDate,
                            columnTitle=column.title,
                        )
                    )
    due_cards.sort(key=lambda card: (card.dueDate, card.boardId))
    return Overview(boards=boards, dueCards=due_cards)
