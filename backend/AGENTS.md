# Backend

Python FastAPI app managed with uv. Serves the API under `/api` and the static frontend at `/`.

## Structure

- `pyproject.toml` / `uv.lock` - dependencies (dev group: pytest, httpx)
- `app/main.py` - FastAPI app; `GET /api/health`; mounts `static/` at `/` (mounted last so API routes take precedence)
- `static/` - static site served at `/`; filled with the frontend export (`frontend/out`) in the Docker image, absent locally (gitignored)
- `tests/` - pytest tests using FastAPI `TestClient`

## Commands (run from backend/)

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
