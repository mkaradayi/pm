# Project Plan

Each part ends with its tests passing and the success criteria met. Check off substeps as they are completed. Stop for user review at the end of each part.

## Decisions

- Single Docker container: multi-stage build (Node builds the Next.js static export, Python image runs FastAPI with uv). FastAPI serves the static site at `/` and the API under `/api`.
- App served at http://localhost:8000.
- Auth: hardcoded `user` / `password`. `POST /api/login` sets an httpOnly session cookie (random token kept in an in-memory dict on the backend; restarting the server logs users out). All `/api/board` and `/api/chat` routes require the cookie.
- Database: SQLite at `/app/data/pm.db` inside the container, persisted with a Docker named volume. Tables `users` and `boards`; the board is stored as a JSON blob in the `BoardData` shape from `frontend/src/lib/kanban.ts`. Created automatically if missing.
- Board API replaces the whole board on save (`PUT /api/board`). No per-card endpoints.
- AI: OpenRouter through the `openai` Python SDK (`base_url=https://openrouter.ai/api/v1`), model `openai/gpt-oss-120b`, Structured Outputs via JSON schema. Chat history is kept client-side only and sent with each request.
- Backend tests: pytest with FastAPI `TestClient`, using a temporary SQLite file. AI calls are mocked in unit tests; one live connectivity test runs only when `OPENROUTER_API_KEY` is set.
- Frontend tests: Vitest for unit tests; Playwright e2e runs against the running container on port 8000 from Part 3 onward.

## Part 1: Plan

- [x] Review AGENTS.md and the existing frontend code
- [x] Resolve open questions with the user (card editing, auth, DB shape, chat history)
- [x] Enrich this document with substeps, tests and success criteria
- [x] Create `frontend/AGENTS.md` describing the existing code
- [x] User reviews and approves this plan

Success criteria: the user approves this plan.

## Part 2: Scaffolding

- [x] `backend/pyproject.toml` (uv project) with FastAPI, uvicorn; dev deps pytest, httpx
- [x] `backend/app/main.py`: FastAPI app with `GET /api/health` returning `{"status": "ok"}`, and a static mount at `/` serving `backend/static/` (a placeholder `index.html` for now)
- [x] Placeholder `index.html` that shows "Hello world" and fetches `/api/health`, displaying the result
- [x] `Dockerfile` at the project root: Python slim base, uv installed, `uv sync --locked`, runs uvicorn on 0.0.0.0:8000
- [x] `.dockerignore` (node_modules, .next, out, .venv, .env, data)
- [x] `scripts/start.sh` and `scripts/stop.sh` (Mac/Linux), `scripts/start.ps1` and `scripts/stop.ps1` (PC): build image, run container `pm` with `-p 8000:8000 --env-file .env -v pm-data:/app/data`; stop removes the container
- [x] `backend/tests/test_health.py`
- [x] Update `backend/AGENTS.md` and `scripts/AGENTS.md`
- [x] Verify in Docker (build, start, page and API work, stop)

Tests:
- `uv run pytest` passes (health endpoint returns 200 and `{"status": "ok"}`)
- Manual: run the start script, open http://localhost:8000, see "Hello world" and the API result; run the stop script and confirm the container is gone

Success criteria: one command starts the container on each OS, the static page and API both work, and one command stops it.

## Part 3: Add in Frontend

- [x] `next.config.ts`: `output: "export"`
- [x] Dockerfile: add a Node stage that runs `npm ci && npm run build` and copies `frontend/out` into the Python image as the static directory
- [x] Remove the Part 2 placeholder page
- [x] Add inline card editing: an "Edit" button on `KanbanCard` swaps it to a title input and details textarea with Save and Cancel; `KanbanBoard` gets a `handleEditCard`
- [x] Point Playwright `baseURL` at http://localhost:8000 and drop the dev `webServer` (tests run against the container)
- [x] Unit tests: edit card (save and cancel), moveCard edge cases (same position, unknown ids)
- [x] E2E tests: board loads at `/`, rename column, add, edit and delete card, drag between columns

Tests: `npm run test:unit` and `npm run test:e2e` (against the container) pass.

Success criteria: the demo Kanban board, including card editing, is served by FastAPI at http://localhost:8000.

## Part 4: Fake user sign in

- [x] Backend: `POST /api/login` (`{username, password}`; 401 on bad credentials, sets cookie on success), `POST /api/logout` (clears session), `GET /api/me` (401 if no valid session, else `{username}`)
- [x] Frontend: `LoginForm` component; `page.tsx` calls `/api/me` on load and shows either the login form or the board; a "Log out" button in the board header
- [x] Show an error message on failed login
- [x] Backend tests: login success and failure, me with and without cookie, logout invalidates the session
- [x] Unit tests: login form submits, shows an error on 401, logout returns to login (fetch mocked)
- [x] E2E tests: `/` shows login; wrong password shows an error; correct login shows the board; logout returns to login; reload keeps you logged in

Success criteria: the board is only visible after signing in with `user` / `password`, and logging out works.

## Part 5: Database modeling

- [x] Write `docs/DATABASE.md`:
  - `users(id INTEGER PK, username TEXT UNIQUE NOT NULL)`
  - `boards(id INTEGER PK, user_id INTEGER UNIQUE REFERENCES users(id), data TEXT NOT NULL)` where `data` is `BoardData` JSON
  - Example board JSON
  - Lifecycle: DB and tables are created on startup if missing; `user` is seeded; a user's board is created from the default seed board on first read
- [x] User reviews and signs off

Success criteria: the user approves `docs/DATABASE.md`.

## Part 6: Backend

- [ ] `backend/app/db.py`: sqlite3 connection, `init_db()` (create tables, seed `user`), `get_board(user_id)`, `save_board(user_id, board)`
- [ ] Pydantic models `Card`, `Column`, `BoardData` mirroring the frontend types
- [ ] Routes: `GET /api/board` returns the user's board (creating the default one if missing); `PUT /api/board` validates and saves the full board
- [ ] DB path configurable through an env var so tests use a temp file
- [ ] Backend tests: DB file is created when missing; default board is returned on first read; PUT then GET round-trips; invalid payload returns 422; routes return 401 without a session; boards of different users are isolated

Success criteria: `uv run pytest` passes and data persists across container restarts (named volume).

## Part 7: Frontend + Backend

- [ ] `frontend/src/lib/api.ts`: `getBoard()`, `saveBoard(board)`
- [ ] `KanbanBoard` loads the board from the API on mount (shows a loading state) and saves after every change (rename, add, edit, delete, move)
- [ ] Remove `initialData` from the frontend (the seed board now lives in the backend)
- [ ] Unit tests: board renders the fetched data; each action calls `saveBoard` with the expected board (fetch mocked)
- [ ] E2E tests: each action survives a page reload; logging out and back in shows the same board

Success criteria: the board is fully persistent, and all unit and e2e tests pass.

## Part 8: AI connectivity

- [ ] Add the `openai` dependency; `backend/app/ai.py` with a client configured for OpenRouter using `OPENROUTER_API_KEY`
- [ ] `ask(messages)` helper that returns the model's text
- [ ] Live test `backend/tests/test_ai_live.py`: asks "What is 2+2?" and asserts that "4" is in the reply; skipped when no key is set
- [ ] Check that the model returns valid Structured Outputs (json_schema) through OpenRouter; if it doesn't, find out why and configure provider routing

Success criteria: the live test passes inside the container and Structured Outputs support is confirmed.

## Part 9: AI with the board

- [ ] `POST /api/chat` with request `{message, history: [{role, content}]}`; requires a session
- [ ] Backend builds the prompt: a system prompt explaining the board JSON and the rules (keep column ids fixed, card ids unique), the current board JSON, the history and the new message
- [ ] Response schema (Structured Outputs): `{reply: string, board: BoardData | null}`
- [ ] If `board` is returned, validate it against the Pydantic model, check that the column ids are unchanged and every card id referenced by a column exists, then save it
- [ ] Return `{reply, board}` to the client (`board` is the saved board, or null)
- [ ] Unit tests (AI mocked): reply only leaves the board untouched; reply with board saves it; an invalid board from the AI is not saved and the reply is still returned; history is passed through; 401 without a session
- [ ] Live test (skipped without a key): "Add a card called Test to Backlog" results in the board containing that card

Success criteria: the AI can create, edit and move one or more cards through chat, and all tests pass.

## Part 10: AI chat sidebar

- [ ] `ChatSidebar` component: a collapsible panel on the right with a message list, input and send button (purple), and a loading indicator while waiting; uses the project color scheme
- [ ] History kept in React state and sent with each request
- [ ] When the response includes `board`, update the board state in `KanbanBoard` so the UI refreshes immediately
- [ ] Show an error message if the request fails
- [ ] Unit tests: sending a message shows the user message and the reply; a returned board updates the rendered board; the error state shows (fetch mocked)
- [ ] E2E tests: open the sidebar, send a message, see a reply (live key required; otherwise skipped)

Success criteria: the user can chat with the AI in the sidebar, and board changes made by the AI appear without a reload.
