# Database

SQLite, accessed with Python's built-in `sqlite3` module. One file, created automatically if it does not exist.

- Path: `PM_DB_PATH` env var, default `data/pm.db` (relative to the backend working directory, so `/app/data/pm.db` in the container).
- In Docker, `/app/data` is the `pm-data` named volume, so data survives container restarts and rebuilds.

## Schema

```sql
CREATE TABLE IF NOT EXISTS users (
    id       INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS boards (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data    TEXT NOT NULL  -- board JSON, see below
);
```

- `users` supports multiple users for the future. No password column: for the MVP the only credentials are the hardcoded `user` / `password`.
- `boards.user_id` is `UNIQUE`: one board per user for the MVP. Dropping the constraint later allows multiple boards.
- Sessions are not stored in the database (in-memory on the backend, see `backend/app/auth.py`).

## Board JSON

`boards.data` holds the whole board as one JSON document, the same shape as `BoardData` in `frontend/src/lib/kanban.ts`:

```json
{
  "columns": [
    { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"] },
    { "id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"] },
    { "id": "col-progress", "title": "In Progress", "cardIds": [] },
    { "id": "col-review", "title": "Review", "cardIds": [] },
    { "id": "col-done", "title": "Done", "cardIds": [] }
  ],
  "cards": {
    "card-1": { "id": "card-1", "title": "Align roadmap themes", "details": "Draft quarterly themes with impact statements and metrics." },
    "card-2": { "id": "card-2", "title": "Gather customer signals", "details": "Review support tags, sales notes, and churn feedback." },
    "card-3": { "id": "card-3", "title": "Prototype analytics view", "details": "Sketch initial dashboard layout and key drill-downs." }
  }
}
```

- `columns` is ordered (display order); each column's `cardIds` is ordered (card order within the column).
- `cards` maps card id to card.
- Columns are fixed: their ids and count never change; only `title` can be renamed.
- Every id in a column's `cardIds` must exist in `cards`, and each card belongs to exactly one column.

The backend validates the shape with Pydantic models (`Card`, `Column`, `BoardData`) on every write, and checks the rules above for boards returned by the AI (Part 9).

## Why a JSON blob

- The board is always read and written as a whole: the frontend saves the full board, and the AI receives and returns the full board.
- One small board per user, so there is no need to query individual cards.
- Keeps the backend to two queries: read board, replace board.

## Lifecycle

1. On startup, the backend creates the database file and tables if missing, and inserts the `user` row if missing.
2. `GET /api/board`: looks up the signed-in user's board; if there is none, inserts the default seed board (5 columns, 8 cards, moved from the frontend's `initialData`) and returns it.
3. `PUT /api/board`: validates the body and replaces `boards.data` for the signed-in user.
