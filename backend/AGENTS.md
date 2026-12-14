# Backend

Python FastAPI app managed with uv. Serves the API under `/api` and the static frontend at `/`.

## Structure

- `pyproject.toml` / `uv.lock` - dependencies (dev group: pytest, httpx, python-dotenv, ruff)
- `app/main.py` - app wiring only: runs `init_db()` on startup, includes `api_router`, mounts `static/` at `/` (mounted last so API routes take precedence)
- `app/models.py` - Pydantic `Card`, `Column`, `BoardData` (same shape as the frontend `BoardData`)
- `app/seed.py` - `DEFAULT_BOARD`, the board every user starts with
- `app/db.py` - SQLite (see `docs/DATABASE.md`); path from `PM_DB_PATH` (default `data/pm.db`); `init_db()`, `get_board(username)` (creates `DEFAULT_BOARD` on first read), `save_board(username, board)`
- `app/auth.py` - hardcoded credentials (`user` / `password`), in-memory session store (lost on restart), `current_user` dependency (username or 401) and its `CurrentUser` alias
- `app/ai/openrouter.py` - OpenRouter via the `openai` SDK; model `openai/gpt-oss-120b`; key from `OPENROUTER_API_KEY`; `ask(messages)` returns the reply text; `ask_structured(messages, Model)` returns a strict json_schema reply parsed into a Pydantic model (sends `provider.require_parameters: true`)
- `app/ai/board_chat.py` - `respond(board, history, message)` returns `(reply, board | None)`: sends the system prompt, current board (cards as a list, since strict schema forbids dict keys), history and message to the AI. The AI answers `{reply, operations}`; each operation is `create_card`, `edit_card`, `move_card`, `delete_card` or `rename_column` with flat nullable fields (`card_id`, `column_id`, `title`, `details`, `position`). `apply_operations` applies them in order to a copy of the board (the backend generates new card ids); an unknown card/column or empty title rejects the whole change, which is logged and the reply gets a "could not be applied" note. The AI no longer returns a whole board: `gpt-oss-120b` abbreviated or garbled unchanged cards when it had to rewrite the board
- `app/routes/` - thin HTTP handlers, combined under `/api` by `api_router` in `__init__.py`:
  - `health.py` - `GET /api/health`
  - `auth.py` - `POST /api/login` (sets an httpOnly `session` cookie), `POST /api/logout`, `GET /api/me`
  - `board.py` - `GET /api/board`, `PUT /api/board` (full replace)
  - `chat.py` - `POST /api/chat` (`{message, history}` -> `{reply, board}`); saves the board returned by `board_chat.respond`
  - All routes except health, login and logout require a session.
- `static/` - static site served at `/`; filled with the frontend export (`frontend/out`) in the Docker image, absent locally (gitignored)
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `PM_DB_PATH` at a temp file per test and provides `client` / `auth_client` fixtures; `test_chat.py` mocks `openrouter.ask_structured`; `test_ai_live.py` calls OpenRouter for real (loads the project `.env`, skipped without a key)

## Commands (run from backend/)

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run ruff check .` / `uv run ruff format .` - lint / format
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
