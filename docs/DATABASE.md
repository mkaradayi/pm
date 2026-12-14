# Database

SQLite, accessed with Python's built-in `sqlite3` module. One file, created automatically if it does not exist.

- Path: `PM_DB_PATH` env var, default `data/pm.db` (relative to the backend working directory, so `/app/data/pm.db` in the container).
- In Docker, `/app/data` is the `pm-data` named volume, so data survives container restarts and rebuilds.

## Schema (version 3)

The version is stored in `PRAGMA user_version`. Foreign keys are enabled on every connection.

```sql
CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,   -- scrypt$<salt hex>$<hash hex>
    created_at    TEXT NOT NULL    -- ISO 8601 UTC
);

CREATE TABLE sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL       -- 30 days after sign in
);

CREATE TABLE boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    data       TEXT NOT NULL,      -- board JSON, see below
    version    INTEGER NOT NULL DEFAULT 1,  -- +1 on every save; sent as the ETag
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX boards_user_id ON boards(user_id);

CREATE TABLE board_revisions (
    id         INTEGER PRIMARY KEY,
    board_id   INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    data       TEXT NOT NULL,      -- board JSON at that point
    source     TEXT NOT NULL,      -- create, user, ai or restore
    created_at TEXT NOT NULL
);
CREATE INDEX board_revisions_board_id ON board_revisions(board_id);
```

- Usernames are unique ignoring case. Passwords are hashed with `hashlib.scrypt` (n=2^14, r=8, p=1, 16-byte random salt).
- Sessions survive server restarts. Expired sessions are deleted when someone signs in.
- A user has any number of boards, and at least one.
- Every board has at least one revision. Each save adds one (the latest is the current state); a user save within 10 seconds of a previous user save updates that revision instead. The newest 50 per board are kept. Restoring copies a revision into `boards.data` as a new `restore` revision. Deleting a user deletes their boards and sessions.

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
    "card-1": { "id": "card-1", "title": "Align roadmap themes", "details": "Draft quarterly themes with impact statements and metrics.", "priority": "high", "dueDate": null, "labels": ["strategy"] },
    "card-2": { "id": "card-2", "title": "Gather customer signals", "details": "Review support tags, sales notes, and churn feedback." },
    "card-3": { "id": "card-3", "title": "Prototype analytics view", "details": "Sketch initial dashboard layout and key drill-downs." }
  }
}
```

- `columns` is ordered (display order); each column's `cardIds` is ordered (card order within the column).
- `cards` maps card id to card. `priority` is `low`, `medium`, `high` or null; `dueDate` is `YYYY-MM-DD` or null; `labels` is a list of up to 10 strings (1-30 chars). These three were added in Part 13 and default to null / `[]` when missing, so older boards load unchanged (no migration). Part 18 added `checklist` (list of `{id, text, done}`, up to 50) and `archived` (bool; archived cards stay in their column's `cardIds` but are hidden and not counted), with defaults `[]` and false.
- Columns are fixed: their ids and count never change; only `title` can be renamed.
- Every id in a column's `cardIds` must exist in `cards`, and each card belongs to exactly one column.

The backend validates the shape with Pydantic models (`Card`, `Column`, `BoardData`) on every write, and checks the rules above for boards returned by the AI (Part 9).

## Why a JSON blob

- A board is always read and written as a whole: the frontend saves the full board, and the AI receives the full board.
- Boards are small, so there is no need to query individual cards.
- Board names live in their own column so the board list does not need to change the JSON.

## Lifecycle

1. On startup, the backend creates the database file and tables if missing (or migrates a version 0 database, see below), makes sure the seed user `user` / `password` exists, and gives every user without a board "My Board" with the default seed board (5 columns, 8 cards).
2. Signing up creates the user and their "My Board" in one transaction. Every user therefore always has at least one board.
3. `POST /api/boards` creates a board with the 5 fixed columns and no cards. `PUT /api/boards/{id}` validates and replaces `data`; `PATCH` renames; `DELETE` removes (not the last one).

## Migrations

- Version 2 (Part 16) to 3: `ALTER TABLE boards ADD COLUMN version` (existing boards start at 1).
- Version 1 (Parts 11-15) to 2: `board_revisions` is created and every board gets a `create` revision with its current data (backfill in `init_db`).

- Version 0 (Parts 5-10): `users(id, username)`, `boards(id, user_id UNIQUE, data)`, sessions in memory. On startup the tables are renamed, the version 1 tables created, rows copied (boards are named "My Board", passwords empty) and the old tables dropped, in one transaction. The seed user's empty password hash is then set; other version 0 users could not sign in before either, so they keep an empty hash (no login).
