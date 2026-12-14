from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Priority = Literal["low", "medium", "high"]
Label = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)
]


class ChecklistItem(BaseModel):
    id: str
    text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
    ]
    done: bool = False


class Card(BaseModel):
    id: str
    title: str
    details: str
    # Added in Part 13; boards saved before have the defaults
    priority: Priority | None = None
    dueDate: date | None = None
    labels: Annotated[list[Label], Field(max_length=10)] = []
    # Added in Part 18
    checklist: Annotated[list[ChecklistItem], Field(max_length=50)] = []
    # Archived cards stay in their column but are hidden
    archived: bool = False


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class BoardData(BaseModel):
    columns: list[Column]
    cards: dict[str, Card]


class BoardSummary(BaseModel):
    id: int
    name: str
    cardCount: int
    updatedAt: str


RevisionSource = Literal["create", "user", "ai", "restore"]


class RevisionSummary(BaseModel):
    id: int
    source: RevisionSource
    createdAt: str
    cardCount: int


class User(BaseModel):
    id: int
    username: str
