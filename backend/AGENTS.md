# Backend

Python FastAPI app managed with uv. Serves the API under `/api` and the static frontend at `/`.

## Structure

- `pyproject.toml` / `uv.lock` - dependencies (dev group: pytest, httpx, python-dotenv, ruff)
- `app/main.py` - app wiring only: runs `init_db()` on startup (with the seed user's password hash), includes `api_router`, mounts `static/` at `/` (mounted last so API routes take precedence)
- `app/models.py` - Pydantic `Card` (with optional `priority`, `dueDate`, `labels`, `checklist` of `ChecklistItem`, `archived`), `Column`, `BoardData` (same shape as the frontend `BoardData`), `BoardSummary`, `User`
- `app/seed.py` - `DONE_COLUMN_ID`, `DEFAULT_BOARD` (a user's first board) and `EMPTY_BOARD` (same columns, no cards; new boards)
- `app/db.py` - SQLite (see `docs/DATABASE.md`); path from `PM_DB_PATH` (default `data/pm.db`); `init_db()` creates or migrates the schema (`SCHEMA_VERSION`) and seeds the user; every user gets "My Board" (`DEFAULT_BOARD`) when created (`create_user`, and `init_db` for users without boards); functions for users, sessions (`SESSION_LIFETIME`), boards and revisions (`add_revision` stores, merges quick user saves within `REVISION_MERGE_WINDOW` and prunes to `MAX_REVISIONS`; `get_board` returns `(board, version)`; `save_board(..., source, expected_version)` returns the new version and raises `VersionConflict` if `expected_version` is stale). Board functions take `user_id` and only touch that user's boards (return None/False otherwise)
- `app/auth.py` - seed credentials (`user` / `password`), scrypt `hash_password` / `verify_password`, `authenticate`, `create_session`, `current_user` dependency (`User` or 401) and its `CurrentUser` alias
- `app/ai/openrouter.py` - OpenRouter via the `openai` SDK; model `openai/gpt-oss-120b`; key from `OPENROUTER_API_KEY`; `ask(messages)` returns the reply text; `ask_structured(messages, Model)` returns a strict json_schema reply parsed into a Pydantic model (sends `provider.require_parameters: true`)
- `app/ai/board_chat.py` - `respond(board, history, message)` returns `(reply, board | None)`: sends the system prompt, current board (cards as a list, since strict schema forbids dict keys), history and message to the AI. The AI answers `{reply, operations}`; each operation is `create_card`, `edit_card`, `move_card`, `archive_card`, `delete_card` (permanent), `rename_column`, `add_checklist_item` or `set_checklist_item` with flat nullable fields (`card_id`, `column_id`, `title`, `details`, `position`, `priority`, `due_date`, `labels`, `item_id`, `done`; null keeps a value, `"none"` / `""` / `[]` clear priority / due date / labels). The prompt includes today's date. `apply_operations` applies them in order to a copy of the board (the backend generates new card ids); an unknown card/column or empty title rejects the whole change, which is logged and the reply gets a "could not be applied" note. The AI no longer returns a whole board: `gpt-oss-120b` abbreviated or garbled unchanged cards when it had to rewrite the board
- `app/routes/` - thin HTTP handlers, combined under `/api` by `api_router` in `__init__.py`:
  - `health.py` - `GET /api/health`
  - `auth.py` - `POST /api/login` (sets an httpOnly `session` cookie), `POST /api/register` (201, signs in; 409 taken; 422 invalid), `POST /api/logout`, `GET /api/me` (`{id, username}`), `POST /api/account/password` (`{currentPassword, newPassword}`; 403 wrong password; signs out other sessions), `POST /api/account/delete` (`{password}`)
  - Board versions: responses that return a board set `ETag: "<version>"`; `PUT` accepts `If-Match` (412 if stale, 400 if malformed; unconditional without it)
  - `boards.py` - `GET`/`POST /api/boards`, `GET`/`PUT`/`PATCH`/`DELETE /api/boards/{id}` (404 if not the user's; 409 deleting the only board); `get_board_or_404` helper; `GET /api/boards/{id}/revisions` (newest first), `POST /api/boards/{id}/revisions/{revisionId}/restore` (returns the board)
  - Card counts (board summaries, revisions, overview) leave out archived cards
  - `overview.py` - `GET /api/overview`: `{boards: [{id, name, updatedAt, cardCount, columns: [{id, title, cardCount}]}], dueCards: [{boardId, boardName, cardId, title, priority, dueDate, columnTitle}]}`; due cards exclude the Done column and are sorted by date (overdue is decided by the client)
  - `chat.py` - `POST /api/boards/{id}/chat` (`{message, history}` -> `{reply, board, undoRevisionId}`); saves the board returned by `board_chat.respond` as an `ai` revision only if the board's version is unchanged since the request started (else the reply gets `CHANGED_NOTE` and `board` is null); `undoRevisionId` is the revision before it
  - All routes except health, login, register and logout require a session.
- `static/` - static site served at `/`; filled with the frontend export (`frontend/out`) in the Docker image, absent locally (gitignored)
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `PM_DB_PATH` at a temp file per test and provides `client`, `auth_client` (seed user) and `board_url` (its first board) fixtures and a `register()` helper; `test_db.py` covers creation and the version 0 migration; `test_chat.py` mocks `openrouter.ask_structured`; `test_ai_live.py` calls OpenRouter for real (loads the project `.env`, skipped without a key)

## Commands (run from backend/)

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run ruff check .` / `uv run ruff format .` - lint / format
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
