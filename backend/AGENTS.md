# Backend

Python FastAPI app managed with uv. Serves the API under `/api` and the static frontend at `/`.

## Structure

- `pyproject.toml` / `uv.lock` - dependencies (dev group: pytest, httpx, python-dotenv)
- `app/auth.py` - hardcoded sign in (`user` / `password`): `POST /api/login` sets an httpOnly `session` cookie, `POST /api/logout`, `GET /api/me`; sessions are an in-memory dict (lost on restart); `current_user` dependency returns the username or raises 401
- `app/models.py` - Pydantic `Card`, `Column`, `BoardData` (same shape as the frontend `BoardData`)
- `app/db.py` - SQLite (see `docs/DATABASE.md`); path from `PM_DB_PATH` (default `data/pm.db`); `init_db()`, `get_board(username)` (creates `DEFAULT_BOARD` on first read), `save_board(username, board)`
- `app/board.py` - `GET /api/board`, `PUT /api/board` (full replace); both require a session
- `app/ai.py` - OpenRouter via the `openai` SDK; model `openai/gpt-oss-120b`; key from `OPENROUTER_API_KEY`; `ask(messages)` returns the reply text
- `app/main.py` - FastAPI app; runs `init_db()` on startup; includes the auth and board routers; `GET /api/health`; mounts `static/` at `/` (mounted last so API routes take precedence)
- `static/` - static site served at `/`; filled with the frontend export (`frontend/out`) in the Docker image, absent locally (gitignored)
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `PM_DB_PATH` at a temp file per test and provides `client` / `auth_client` fixtures; `test_ai_live.py` calls OpenRouter for real (loads the project `.env`, skipped without a key)

## Commands (run from backend/)

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
