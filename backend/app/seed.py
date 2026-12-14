from app.models import BoardData

# Cards in this column are finished: never overdue, not listed as due
DONE_COLUMN_ID = "col-done"

# A user's first board. New boards start as EMPTY_BOARD. frontend/src/test/board.ts keeps an identical copy.
DEFAULT_BOARD = BoardData.model_validate(
    {
        "columns": [
            {"id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"]},
            {"id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"]},
            {
                "id": "col-progress",
                "title": "In Progress",
                "cardIds": ["card-4", "card-5"],
            },
            {"id": "col-review", "title": "Review", "cardIds": ["card-6"]},
            {"id": "col-done", "title": "Done", "cardIds": ["card-7", "card-8"]},
        ],
        "cards": {
            "card-1": {
                "id": "card-1",
                "title": "Align roadmap themes",
                "details": "Draft quarterly themes with impact statements and metrics.",
                "priority": "high",
                "labels": ["strategy"],
            },
            "card-2": {
                "id": "card-2",
                "title": "Gather customer signals",
                "details": "Review support tags, sales notes, and churn feedback.",
                "priority": "medium",
                "labels": ["research"],
            },
            "card-3": {
                "id": "card-3",
                "title": "Prototype analytics view",
                "details": "Sketch initial dashboard layout and key drill-downs.",
                "dueDate": "2026-03-15",
                "labels": ["design"],
            },
            "card-4": {
                "id": "card-4",
                "title": "Refine status language",
                "details": "Standardize column labels and tone across the board.",
                "priority": "low",
            },
            "card-5": {
                "id": "card-5",
                "title": "Design card layout",
                "details": "Add hierarchy and spacing for scanning dense lists.",
                "checklist": [
                    {"id": "item-1", "text": "Spacing scale", "done": True},
                    {"id": "item-2", "text": "Type hierarchy", "done": False},
                ],
                "priority": "medium",
                "labels": ["design"],
            },
            "card-6": {
                "id": "card-6",
                "title": "QA micro-interactions",
                "details": "Verify hover, focus, and loading states.",
                "priority": "high",
                "dueDate": "2026-02-20",
            },
            "card-7": {
                "id": "card-7",
                "title": "Ship marketing page",
                "details": "Final copy approved and asset pack delivered.",
            },
            "card-8": {
                "id": "card-8",
                "title": "Close onboarding sprint",
                "details": "Document release notes and share internally.",
            },
        },
    }
)

# Same columns as DEFAULT_BOARD, no cards
EMPTY_BOARD = BoardData(
    columns=[
        column.model_copy(update={"cardIds": []}) for column in DEFAULT_BOARD.columns
    ],
    cards={},
)
