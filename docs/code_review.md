# Code Review

Date: 2026-12-06. Scope: the whole repo at commit `8e8ca75` (backend, frontend, Docker, scripts, tests, docs).

At review time, every check passed: 26 backend tests, 21 unit tests and 11 e2e tests, plus lint and type checks. The code is small, readable and consistent with the plan. The findings below are ordered by priority. Each one has a suggested action.

## Summary

| # | Priority | Area | Finding |
|---|---|---|---|
| 1 | High | Frontend | Failed board saves are silently ignored, so edits can be lost without the user knowing |
| 2 | High | Docker | The container is reachable from the whole network with a known password, which exposes the OpenRouter key's credit |
| 3 | Medium | Backend | `PUT /api/board` does not enforce the board rules that the AI path enforces |
| 4 | Medium | Backend | AI failures become unhandled 500s, and there is no request timeout |
| 5 | Medium | Backend | Local tests run on Python 3.14, but the container runs 3.13 |
| 6 | Medium | Frontend | A `401` is not handled after sign-in (for example after a server restart) |
| 7 | Low | Backend | Two concurrent first reads of a board can hit a UNIQUE error |
| 8 | Low | Frontend | Column rename sends a full-board PUT on every keystroke and allows empty titles |
| 9 | Low | Frontend | New cards default to "No details yet." while every other path uses an empty string |
| 10 | Low | Docker | The `uv:latest` base image is unpinned, and `.dockerignore` misses some paths |
| 11 | Low | Backend | Sessions never expire, and chat input and history have no size limit |
| 12 | Low | Tooling | ruff formatting drift in 5 files; backend docs do not mention ruff |
| 13 | Low | Tests | Some backend tests bypass the shared fixtures |
| 14 | Low | Frontend | Small cleanups: `moveCard` checks, `next start` script, duplicate `test` script |
| 15 | Low | Frontend | No keyboard drag and drop, and the draggable card wraps buttons |
| 16 | Info | Dependencies | Several packages are behind their latest versions |
| 17 | Info | Docs | No root README with how to run the app |

## Findings

### 1. Failed board saves are silently ignored (High)

`frontend/src/lib/api.ts:20` `saveBoard` never checks `response.ok`, and the queue swallows errors with `.catch(() => undefined)`. `fetch` only rejects on network failure. So a save that gets `401`, `422` or `500`, or fails because the server is down, looks successful in the UI.

Scenario: the user is signed in and the server restarts. This happens on every `scripts/start.*`, because sessions are kept in memory. The user keeps editing and every save gets `401`. The board looks fine until the next reload, and then all those edits are gone.

Action: have `saveBoard` throw when `!response.ok`. In `KanbanBoard`, show a short "Changes not saved" message, and send the user back to the login form on `401` (see #6). Add a unit test with `mockApi` returning 401 or 500 for `PUT /api/board`.

### 2. Container is reachable from the network with a known password (High)

`scripts/start.sh:7` and `scripts/start.ps1:7` publish the container with `-p 8000:8000`. That binds to all host interfaces, so anyone on the same LAN or VPN (this machine runs Tailscale) can sign in with `user` / `password`. They can then call `POST /api/chat`, which spends credit on the OpenRouter key.

Action: bind to the loopback address only, using `-p 127.0.0.1:8000:8000`, in both start scripts. This matches the requirement that the MVP runs locally.

### 3. `PUT /api/board` does not enforce the board rules (Medium)

`docs/DATABASE.md` says that columns are fixed, that every card is in exactly one column, and that every `cardIds` entry exists. `backend/app/chat.py:69` `from_ai_board` checks these rules for AI boards only. `backend/app/board.py:20` stores any shape-valid board. That includes boards with changed column ids, missing cards, and cards whose key differs from their `id`.

A broken board then breaks other parts of the app:
- The frontend renders `board.cards[cardId]` as `undefined`, which crashes `KanbanCard`.
- Every AI board is rejected, because `from_ai_board` compares against the broken current board.

Action: move the rule check into one function in `models.py` or `db.py`, say `check_board(board, current)`, and call it from both `PUT /api/board` (return 422) and `chat`. Add the existing `break_*` cases from `test_chat.py` as PUT tests.

### 4. AI failures become unhandled 500s, and there is no timeout (Medium)

There are two problems in `backend/app/ai.py:26`:
- `message.parsed` is `None` when the model refuses. `chat.py:90` then raises `AttributeError` on `result.board`.
- `parse` raises on output that was cut off or is invalid. OpenRouter errors such as 429 and 5xx, and network errors, also propagate.

All of these become a bare 500. The frontend then shows "Could not reach the AI", with nothing in the logs about the cause apart from the traceback. The client also has no explicit timeout. The OpenAI SDK default is long, with retries, so a stuck provider can leave the chat on "Thinking..." for minutes.

Action:
- Set an explicit `timeout` (for example 60s) on the `OpenAI` client.
- In `chat`, catch exceptions from the AI call around `ai.ask_structured`, log them, and return a 502 with a short message.
- Treat a `None` parse the same way.

This also helps diagnose the open live-flakiness item in PLAN.md.

### 5. Python version differs between local runs and Docker (Medium)

`backend/pyproject.toml` has `requires-python = ">=3.13"`, and there is no `.python-version`. Locally, `uv run` picks Python 3.14.7, which is what the test run used. The Dockerfile uses `python:3.13-slim`. So the tests do not run on the interpreter that ships.

Action: add `backend/.python-version` containing `3.13` (or move both to 3.14) so that uv and Docker agree.

### 6. A `401` after sign-in is not handled (Medium)

`page.tsx` checks the session only once, on load. After that:
- `getBoard` (`api.ts:12`) parses the `401` body `{detail: ...}` as a board, and `KanbanBoard` crashes on `board.columns.map`.
- `sendChat` reports a `401` as "Could not reach the AI".
- `getMe` and `getBoard` network failures leave a blank screen or "Loading board..." forever.

Action: one small change covers this and #1. Have the API helpers throw an error that carries the status. Give `KanbanBoard` an `onUnauthorized` callback (from `page.tsx`, the same as logout) and call it on `401`.

### 7. Two concurrent first reads can hit a UNIQUE error (Low)

`backend/app/db.py:101` `get_board` does a SELECT, then an INSERT. Two first requests at the same time, for example `GET /api/board` and `POST /api/chat`, can both miss the row. The second INSERT then fails the `boards.user_id` UNIQUE constraint, which gives a 500.

Action: use `INSERT OR IGNORE INTO boards ...`, then always SELECT. It is still two queries and needs no locking.

### 8. Column rename saves on every keystroke and allows empty titles (Low)

`KanbanColumn.tsx:45` calls `onRename` on each `onChange`. Each call queues a full-board `PUT`, so typing a 10-character name sends 10 requests. Also, `sendChat` waits for all of them. An empty title is saved and displayed as a blank heading.

Action: keep the local title in state, and save on `blur` or Enter, ignoring empty or unchanged titles. Update the rename unit and e2e tests to blur or press Enter.

### 9. New cards default to "No details yet." (Low)

`KanbanBoard.tsx:83` stores the literal text "No details yet." when details are empty. Editing a card can store `""`, and the AI is told to use `""`. That gives two kinds of "empty" in the data, and the placeholder becomes real card content that the AI sees.

Action: store `""`, and show the placeholder text in `KanbanCard` only when `details` is empty.

### 10. Dockerfile and `.dockerignore` gaps (Low)

- **Unpinned uv image** (`Dockerfile:11`): `ghcr.io/astral-sh/uv:latest` makes builds unreproducible. Pin a version, for example `ghcr.io/astral-sh/uv:0.x.y`.
- **`.dockerignore` misses some paths**:
  - `data` matches only a root-level `data`, so `backend/data/` (the local DB) is still sent in the build context.
  - `frontend/test-results` and `frontend/playwright-report` are not excluded, so they invalidate the `COPY frontend/` cache.
  - Use `**/data`, `**/test-results` and `**/playwright-report`.
- **Root user**: the container runs as root. That is acceptable for a local MVP and is noted only for later.

### 11. No session expiry and no input size limits (Low)

`auth.py:11` keeps sessions forever, and every login adds one. `ChatRequest` in `chat.py:44` has no size limits on `message` or `history`. The client sends the whole history with each message, so token cost grows over the conversation. For a local single-user MVP this is acceptable. Once #2 is fixed, the risk is mostly cost.

Action: optional. Cap the history the backend forwards, for example the last 20 messages. Leave sessions as they are for the MVP.

### 12. ruff formatting drift and docs (Low)

`uv run ruff check .` passes. `uv run ruff format --check .` would reformat `app/chat.py`, `app/db.py`, `tests/test_ai_live.py`, `tests/test_board.py` and `tests/test_chat.py`, mostly long lines. `backend/AGENTS.md` does not mention ruff yet.

Action: either set `line-length = 100` under `[tool.ruff]` and run `uv run ruff format .` once, or decide not to use the formatter. Add `uv run ruff check .` to `backend/AGENTS.md`.

### 13. Some backend tests bypass the shared fixtures (Low)

`tests/test_auth.py` and `tests/test_health.py` build `TestClient(app)` themselves, and `test_health.py` does it at module level. As a result they skip the lifespan (`init_db`). They pass only because those routes do not touch the DB.

Action: use the `client` fixture from `conftest.py` and delete `make_client()` and the module-level client.

### 14. Small frontend cleanups (Low)

- **Duplicate checks** (`kanban.ts:40-45`): the `!activeColumn || !overColumn` check after `findColumnId` can never fire. Remove it.
- **Unused `start` script** (`package.json`): `"start": "next start"` does not work with `output: "export"`. Remove it.
- **Duplicate test script**: `"test"` and `"test:unit"` are the same. Keep one.
- **Random ids**: `createId` uses `Math.random`. `crypto.randomUUID()` is simpler and does not collide.

### 15. Accessibility of drag and drop (Low)

Only `PointerSensor` is registered (`KanbanBoard.tsx:28`), so cards cannot be moved with the keyboard. `useSortable` attributes give the `<article>` the `role="button"` and `tabIndex=0` attributes, while it also contains the Edit and Remove buttons. That nests interactive elements.

Action: add `KeyboardSensor` with `sortableKeyboardCoordinates`. Consider putting `listeners` and `attributes` on a drag handle instead of the whole card.

### 16. Outdated dependencies (Info)

From `npm outdated` and `uv tree --outdated` on 2026-12-06:

| Area | Package | Current | Latest |
|---|---|---|---|
| Frontend | `next`, `eslint-config-next` | 16.1.6 | 16.5.0 |
| Frontend | `react`, `react-dom` | 19.2.3 | 19.3.1 |
| Frontend | `vitest`, `@vitest/coverage-v8` | 3.2.4 | 5.1.2 (major) |
| Frontend | `@playwright/test` | 1.58.0 | 1.65.2 |
| Frontend | `tailwindcss` | 4.1.18 | 4.3.5 |
| Frontend | `typescript` | 5.9.3 | 7.0.2 (major) |
| Frontend | `eslint` | 9.39.2 | 10.16.0 (major) |
| Frontend | `jsdom` | 27.0.1 | 31.0.1 (major) |
| Frontend | `@types/node` | 20 | 26 (the Docker image uses Node 24) |
| Backend | `fastapi` | 0.162.0 | 0.165.2 |
| Backend | `openai` | 3.45.0 | 3.65.0 |
| Backend | `uvicorn` | 0.54.0 | 0.55.0 |

Action: take the minor and patch updates now, and do the major updates (vitest, typescript, eslint, jsdom) one at a time, with the full test suite after each. Set `@types/node` to `^24` to match the runtime. The `httpx2` open item in PLAN.md still needs approval.

### 17. No root README (Info)

AGENTS.md asks for a minimal README, but there is only `frontend/README.md`.

Action: add a short root `README.md` covering what the app is, putting `OPENROUTER_API_KEY` in `.env`, `scripts/start.*` and `scripts/stop.*`, and the URL.

## What is in good shape

- **Small, consistent code**: there is no dead abstraction, and each module does one thing.
- **AI validation**:
  - The AI's board is checked before it is saved.
  - A rejected board is logged.
  - `require_parameters` correctly makes sure Structured Outputs is honored.
- **Safe markdown**: AI replies go through `react-markdown`, which does not render raw HTML and sanitizes URLs by default.
- **SQL**: all queries use parameters, the JSON-blob design suits a single-board-per-user MVP, and the DB is created on startup.
- **Ordered saves**: queued saves keep the server's board in order, and `sendChat` waits for them.
- **Tests**: they cover each feature at the unit and e2e levels, and the live AI tests skip cleanly without a key.
- **Login cookie**: it is `httpOnly`, `SameSite=Lax`, and JSON-only, which protects the API from simple cross-site form posts.

## Suggested order of work

1. #2 bind to localhost (one line in each start script)
2. #1 and #6 surface save failures and handle `401`
3. #3 one shared board-rule check for PUT and chat
4. #4 AI error handling and timeout
5. #5 pin the Python version
6. #7 to #15 low-priority cleanups, then #16 dependency updates
