# Project Plan

Each part ends with its tests passing and the success criteria met. Check off substeps as they are completed. Stop for user review at the end of each part.

## Decisions

- Single Docker container: multi-stage build (Node builds the Next.js static export, Python image runs FastAPI with uv). FastAPI serves the static site at `/` and the API under `/api`.
- App served at http://localhost:8000.
- Auth (Parts 4-10): hardcoded `user` / `password` with in-memory sessions. Since Part 11: user accounts with hashed passwords and sessions in SQLite; `user` / `password` is seeded.
- Database: SQLite, path from `PM_DB_PATH` (default `data/pm.db`, i.e. `/app/data/pm.db` in the container), persisted with the `pm-data` Docker named volume. Tables `users` and `boards`; the board is stored as a JSON blob in the `BoardData` shape from `frontend/src/lib/kanban.ts`. Created automatically if missing. See `docs/DATABASE.md`.
- The default seed board lives in the backend (`DEFAULT_BOARD` in `backend/app/seed.py`); the frontend keeps an identical copy only as a test fixture (`frontend/src/test/board.ts`).
- Board API replaces the whole board on save (`PUT /api/board`). No per-card endpoints. The frontend saves after every change and queues saves so they reach the server in order (last change wins).
- AI: OpenRouter through the `openai` Python SDK (3.x, Chat Completions, `base_url=https://openrouter.ai/api/v1`), model `openai/gpt-oss-120b`, Structured Outputs via strict JSON schema with `provider.require_parameters: true` so only providers that honor `response_format` are used. Chat history is kept client-side only and sent with each request.
- Backend tests: pytest with FastAPI `TestClient`, using a temporary SQLite file per test (`tests/conftest.py`). AI calls are mocked in unit tests; live OpenRouter tests load the key from the project `.env` and are skipped when `OPENROUTER_API_KEY` is not set.
- Frontend tests: Vitest for unit tests (`fetch` stubbed with a fake backend in `src/test/api.ts`); Playwright e2e runs against the running container on port 8000 from Part 3 onward, with one worker because all tests share the `user` board. Each e2e test resets that board to the sample board, so running e2e overwrites the real `user` board.

## Part 1: Plan

- [x] Review AGENTS.md and the existing frontend code
- [x] Resolve open questions with the user (card editing, auth, DB shape, chat history)
- [x] Enrich this document with substeps, tests and success criteria
- [x] Create `frontend/AGENTS.md` describing the existing code
- [x] User reviews and approves this plan

Success criteria: the user approves this plan.

## Part 2: Scaffolding

- [x] `backend/pyproject.toml` (uv project) with FastAPI, uvicorn; dev deps pytest, httpx (python-dotenv added in Part 8)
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

Implementation notes:
- `backend/static/` is filled from `frontend/out` in the Docker image only; it is gitignored and absent locally, so the static mount uses `check_dir=False`. The backend test for `/` was removed; e2e covers serving the page.
- While a card is being edited, dragging is disabled and the dnd-kit ARIA attributes are not applied, because `aria-disabled` on the card made its form inputs read as disabled.
- Playwright `test-results/` is gitignored and untracked.

## Part 4: Fake user sign in

- [x] Backend: `POST /api/login` (`{username, password}`; 401 on bad credentials, sets cookie on success), `POST /api/logout` (clears session), `GET /api/me` (401 if no valid session, else `{username}`)
- [x] Frontend: `LoginForm` component; `page.tsx` calls `/api/me` on load and shows either the login form or the board; a "Log out" button in the board header
- [x] Show an error message on failed login
- [x] Backend tests: login success and failure, me with and without cookie, logout invalidates the session
- [x] Unit tests: login form submits, shows an error on 401, logout returns to login (fetch mocked)
- [x] E2E tests: `/` shows login; wrong password shows an error; correct login shows the board; logout returns to login; reload keeps you logged in

Success criteria: the board is only visible after signing in with `user` / `password`, and logging out works.

Implementation notes:
- Auth lives in `backend/app/auth.py`, which also provides the `current_user` dependency used by later routes.
- E2E sign-in helpers are in `frontend/tests/helpers.ts`.

## Part 5: Database modeling

- [x] Write `docs/DATABASE.md`:
  - `users(id INTEGER PK, username TEXT UNIQUE NOT NULL)`
  - `boards(id INTEGER PK, user_id INTEGER UNIQUE REFERENCES users(id), data TEXT NOT NULL)` where `data` is `BoardData` JSON
  - Example board JSON
  - Lifecycle: DB and tables are created on startup if missing; `user` is seeded; a user's board is created from the default seed board on first read
- [x] User reviews and signs off

Success criteria: the user approves `docs/DATABASE.md`.

## Part 6: Backend

- [x] `backend/app/db.py`: sqlite3 connection (commits and closes per call), `init_db()` (create tables, seed `user`), `get_board(username)`, `save_board(username, board)`
- [x] Pydantic models `Card`, `Column`, `BoardData` mirroring the frontend types
- [x] Routes in `backend/app/board.py`: `GET /api/board` returns the user's board (creating the default one if missing); `PUT /api/board` validates and saves the full board
- [x] DB path configurable through an env var so tests use a temp file
- [x] Backend tests: DB file is created when missing; default board is returned on first read; PUT then GET round-trips; invalid payload returns 422; routes return 401 without a session; boards of different users are isolated

Success criteria: `uv run pytest` passes and data persists across container restarts (named volume). Verified by renaming a column via the API, stopping, rebuilding and restarting the container.

## Part 7: Frontend + Backend

- [x] `frontend/src/lib/api.ts`: `getBoard()`, `saveBoard(board)` (saves queued in order)
- [x] `KanbanBoard` loads the board from the API on mount (shows a loading state) and saves after every change (rename, add, edit, delete, move)
- [x] Remove `initialData` from the frontend (the seed board now lives in the backend; a copy is kept as the test fixture `sampleBoard`)
- [x] Unit tests: board renders the fetched data; each action calls `saveBoard` with the expected board (fetch mocked)
- [x] E2E tests: each action survives a page reload; logging out and back in shows the same board
- [x] E2E isolation: each test resets the board to `sampleBoard` via `PUT /api/board`; Playwright runs with one worker
- [x] Fix test typing: `src/test/vitest.d.ts` references `vitest/globals` so `tsc --noEmit` passes for test files

Success criteria: the board is fully persistent, and all unit and e2e tests pass.

## Part 8: AI connectivity

- [x] Add the `openai` dependency; `backend/app/ai.py` with a client configured for OpenRouter using `OPENROUTER_API_KEY`
- [x] `ask(messages)` helper that returns the model's text
- [x] Live test `backend/tests/test_ai_live.py`: asks "What is 2+2?" and asserts that "4" is in the reply; skipped when no key is set
- [x] Check that the model returns valid Structured Outputs (json_schema) through OpenRouter; if it doesn't, find out why and configure provider routing
  - Result: 8/8 valid strict json_schema replies across 6 providers. Default routing may pick providers that ignore `response_format`, so Part 9 sends `provider.require_parameters: true`.

Success criteria: the live test passes inside the container and Structured Outputs support is confirmed. Verified with `docker exec pm /app/.venv/bin/python -c "..."` (reply: 4).

## Part 9: AI with the board

- [x] `POST /api/chat` with request `{message, history: [{role, content}]}`; requires a session
- [x] Backend builds the prompt: a system prompt explaining the board JSON and the rules (keep column ids fixed, card ids unique), the current board JSON, the history and the new message
- [x] Response schema (Structured Outputs, strict, `provider.require_parameters: true`): `{reply: string, board: BoardData | null}`, except the AI's board has `cards` as a list (strict schema does not allow dict keys); the backend converts it back
- [x] If `board` is returned, validate it against the Pydantic model, check that the column ids are unchanged and every card id referenced by a column exists, then save it; if invalid, append "(The board change could not be applied.)" to the reply
- [x] Return `{reply, board}` to the client (`board` is the saved board, or null)
- [x] Unit tests (AI mocked): reply only leaves the board untouched; reply with board saves it; an invalid board from the AI is not saved and the reply is still returned; history is passed through; 401 without a session
- [x] Live test (skipped without a key): "Add a card called Test to Backlog" results in the board containing that card
- Change after Part 10: the AI now returns a list of operations (`create_card`, `edit_card`, `move_card`, `delete_card`, `rename_column`) instead of the whole board, and the backend applies them. Rewriting the whole board failed often (about half of live move requests): the model replaced unchanged cards with "..." or garbled ids, so the validated board was rejected. Live test added: moving a card.

Success criteria: the AI can create, edit and move one or more cards through chat, and all tests pass.

Implementation notes:
- Route in `backend/app/chat.py`; `ai.ask_structured` uses the SDK's `chat.completions.parse` with a Pydantic model to build the strict schema.
- The AI may also delete cards and rename columns; column ids and order stay fixed. History roles are limited to `user` and `assistant`.
- Verified in Docker: a multi-change chat request (add a card and move a card) was applied and persisted.
- Live reliability: 1 failure in about 30 live runs. Its output was not captured and it did not reproduce; the live test now prints the API response on failure.

## Part 10: AI chat sidebar

- [x] `ChatSidebar` component: a collapsible panel on the right with a message list, input and send button (purple), and a loading indicator while waiting; uses the project color scheme
- [x] History kept in React state and sent with each request
- [x] When the response includes `board`, update the board state so the UI refreshes immediately (the sidebar is rendered inside `KanbanBoard`, which passes `setBoard`)
- [x] Show an error message if the request fails
- [x] Unit tests: sending a message shows the user message and the reply; a returned board updates the rendered board; the error state shows (fetch mocked)
- [x] E2E tests: open the sidebar, send a message, see a reply (live key required; otherwise skipped)

Success criteria: the user can chat with the AI in the sidebar, and board changes made by the AI appear without a reload.

Implementation notes:
- `sendChat` waits for pending board saves so the AI sees the latest board. Edits made while waiting for the AI are replaced by the AI's board.
- The backend logs rejected AI boards (`Rejected AI board: ...` in `docker logs pm`).
- Live reliability: the e2e chat test failed 3 times in one ~10 minute window because the backend rejected the AI's board; it then passed in about 50 further live calls (direct, through the container API and through e2e). The cause was not captured; the new log line will show it next time.

## Backend refactor (after Part 10)

- [x] Split route handlers from logic: `app/routes/` package (health, auth, board, chat) combined under `/api` by `api_router`; `main.py` only wires the app
- [x] `app/auth.py` keeps credentials, sessions and the `CurrentUser` dependency (no routes)
- [x] AI code in the `app/ai/` package: `openrouter.py` (was `app/ai.py`) and `board_chat.py` (prompt, AI board conversion and checks, `respond()`; was the logic half of `app/chat.py`)
- [x] `DEFAULT_BOARD` moved from `db.py` to `app/seed.py`
- [x] Backend tests use the shared `client` fixture; `ruff format` applied

Success criteria: no behavior change. The OpenAPI schema is identical before and after, and all backend, unit and e2e tests pass. Paths in Parts 2 to 10 above refer to the layout before this refactor.

## Part 11: User management

- [x] Schema version 1 (`PRAGMA user_version`): `users` gets `password_hash` and `created_at`, usernames are unique case-insensitively; new `sessions` table; `boards` loses `UNIQUE(user_id)` and gains `name`, `created_at`, `updated_at`. Foreign keys with `ON DELETE CASCADE`
- [x] Migration from version 0 (Parts 5-10) keeps users and boards (each board becomes "My Board"); the seed user's empty password hash is filled in on startup
- [x] Passwords hashed with stdlib `hashlib.scrypt` (random salt, `scrypt$<salt>$<hash>`), no new package
- [x] Sessions stored in SQLite (30 day lifetime, cookie `max_age` matches), so restarting the server no longer signs users out; expired sessions are purged when a new one is created
- [x] `POST /api/register` (username 3-32 of `A-Za-z0-9_.-`, password 8-128 chars; 409 if taken; signs in), `POST /api/account/password` (403 on wrong current password; signs out the user's other sessions), `POST /api/account/delete` (password confirmed; deletes the user, boards and sessions)
- [x] The seed `user` / `password` account still exists
- [x] Frontend: the login form toggles to "Create account"; an Account dialog (from the sidebar) changes the password and deletes the account
- [x] Backend tests: registration, validation, duplicate (case-insensitive) usernames, change password (other sessions signed out), delete account (cascade, username reusable), session survives restart, expired session, hashing, v0 migration
- [x] Unit tests: sign up, taken username, account dialog (change password, wrong password, delete, close)
- [x] E2E tests: sign up / out / in, taken username, change password, delete account

## Part 12: Multiple boards

- [x] API: `GET /api/boards` (summaries `{id, name, cardCount, updatedAt}`; a user without boards gets the seeded "My Board"), `POST /api/boards` (`{name}`, 1-60 chars; new boards have the 5 fixed columns and no cards), `GET`/`PUT`/`PATCH` (rename)/`DELETE /api/boards/{id}`; 404 for other users' boards; deleting the only board returns 409
- [x] Chat moved to `POST /api/boards/{id}/chat`; `/api/board` and `/api/chat` removed
- [x] Frontend: `Workspace` (boards sidebar + selected board + account dialog); `BoardsSidebar` lists, creates, renames (inline, Enter/Escape) and deletes (with `confirm`) boards; the last opened board is remembered in `localStorage`; the sidebar becomes an overlay with a menu button below `md`
- [x] `KanbanBoard` takes `boardId` and `name` and is keyed by board id, so switching boards resets its state and chat history
- [x] Backend tests: CRUD, validation, 404/409, per-user isolation, chat changes only its board
- [x] Unit tests: `Workspace` (list, switch, remember, create, cancel, rename, delete/confirm, only board, chat per board, mobile menu); the fake backend in `src/test/api.ts` is now stateful
- [x] E2E: every test signs up its own throwaway user (`username` fixture in `tests/helpers.ts`, deleted afterwards), so e2e no longer overwrites the `user` board and runs in parallel. New `boards.spec.ts` and `account.spec.ts`

Success criteria: users can sign up, manage their account, and keep several boards; all backend (`uv run pytest`), unit (`npm run test:unit`) and e2e (`npm run test:e2e`) tests pass.

Implementation notes:
- Verified on the real `pm-data` volume: the version 0 database migrated on startup and kept the `user` board (backup taken first).
- Next.js renders an empty `role="alert"` route announcer, so e2e tests filter alerts by text.
- `npm run test:unit -- --coverage` reports coverage for `src/` (about 91% of lines after this Part).

## Part 13: Richer cards

- [x] Card fields `priority` (`low` / `medium` / `high` / null), `dueDate` (`YYYY-MM-DD` / null) and `labels` (up to 10, 1-30 chars each, trimmed); defaults fill in boards saved before this Part, so no DB migration
- [x] Seed board (`DEFAULT_BOARD` and the frontend `sampleBoard`) gives some cards a priority, due date and labels
- [x] Card editor dialog (`CardDialog`) replaces inline card editing: title, details, priority, due date, comma-separated labels
- [x] Cards show a priority badge, due date ("Overdue" outside the Done column) and label chips (`CardMeta`, also in the drag preview)
- [x] AI: operations gain `priority` (`"none"` clears), `due_date` (`""` clears) and `labels` (`[]` clears); null keeps the current value; invalid dates reject the change; the prompt includes today's date
- [x] Backend tests: fields round-trip, validation, old boards get defaults, AI create/edit/clear, invalid dates, today in the prompt; live test sets all three fields
- [x] Unit tests: dialog edit/clear/cancel/close, badges, new cards have empty fields, date and label helpers
- [x] E2E: edit all fields through the dialog and reload; a new user's board equals the frontend `sampleBoard`

Success criteria: cards carry priority, due date and labels, editable by hand and by the AI; all tests pass.

Implementation notes:
- The live field test passed 3 of 3 runs (with the other live tests, 12 of 12).
- Cards added through the form no longer get "No details yet." as details; details stay empty.
- The draggable card is `role="button"` and its accessible name includes its inner buttons' labels, so tests match the edit/delete buttons by exact name or inside the card.

## Part 14: Search and filter

- [x] Filtering runs in the browser on the loaded board (no API change): `CardFilter` with `matchesFilter`, `isFilterActive`, `boardLabels` in `kanban.ts`
- [x] `FilterBar` in the board header: text search (title, details, labels; case-insensitive), priority, label (from the board's labels), "Overdue" toggle (`aria-pressed`; cards in Done never count), "Clear filters"
- [x] Columns show only matching cards, a `visible/total` count while filtered and "No matching cards" when all are hidden; the header shows "N of M cards match"
- [x] Editing, deleting and dragging while filtered keep hidden cards (the board state is never filtered, only the rendering)
- [x] Filters are not saved: they reset on reload and when switching boards
- [x] Unit tests: filter functions; board search, priority/label filters, label options, overdue, clear, delete while filtered
- [x] E2E: search and filters; drag into a column whose cards are hidden, then reload shows all cards kept

Success criteria: cards can be found by text and narrowed by priority, label and overdue; all tests pass.

## Part 15: Overview

- [x] `GET /api/overview`: every board with its card count per column, and every card with a due date outside the Done column (`dueCards`, earliest first, with board and column names). Overdue / due-soon is decided in the browser with the user's local date, like on cards
- [x] "Overview" entry at the top of the sidebar (remembered like boards): totals (boards, cards, overdue), a tile per board (card count, "% done" bar from the Done column, per-column counts; opens the board), "Overdue" and "Due in the next 7 days" lists (open the card's board)
- [x] Fix: the seed board is now created with the user (on sign-up, and at startup for users without boards), not lazily by the first board list. Creating a board through the API before listing used to leave the user without "My Board"; found while taking a screenshot
- [x] "1 card" instead of "1 cards" (`plural` helper)
- [x] Backend tests: overview contents, ordering across boards, Done excluded, renamed columns, isolation; seed board on sign-up before listing; migrated users without a board get one
- [x] Unit tests: `Overview` (totals, tiles, opening boards, due lists, empty states), Workspace overview selection and memory, `isDueSoon`, `plural`. The fake backend in `src/test/api.ts` mirrors the overview rules
- [x] E2E: overview lists boards and due cards, stays selected on reload, opens a board from a due card

Success criteria: users see all boards and what is overdue or due soon in one place; all tests pass.

## Part 16: Undo and board history

- [x] Schema version 2: `board_revisions(id, board_id, data, source, created_at)`; every board has at least one revision (created with the board; existing boards get one on migration)
- [x] Every save stores a revision (`source`: `create`, `user`, `ai`, `restore`); consecutive user saves within 10 seconds update the latest user revision instead (typing a column title would otherwise create one per key); the last 50 revisions per board are kept
- [x] `GET /api/boards/{id}/revisions` (newest first: `{id, source, createdAt, cardCount}`), `POST /api/boards/{id}/revisions/{revisionId}/restore` (saves that state as a new `restore` revision)
- [x] Chat response gains `undoRevisionId` (the revision before the AI change, or null); the chat shows "Undo AI change" until the board is changed by hand
- [x] History dialog from the board header: lists revisions and restores one (with confirmation)
- [x] Tests: backend (revisions, coalescing, pruning, restore, isolation, migration), unit (history dialog, undo), e2e (restore from history; AI undo with the live key)

Success criteria: any earlier board state, including the one before an AI change, can be restored; all tests pass.

Implementation notes:
- `save_board` returns the new revision id (None for an unknown board); `latest_revision_id` gives the chat its undo point.
- The fake backend in `src/test/api.ts` keeps revisions too but does not merge quick saves (backend tests cover merging).
- Verified on the real `pm-data` volume: version 1 migrated to 2 and every board got one revision.

## Part 17: Safe concurrent saves

- [x] Schema version 3: `boards.version`, incremented by every save (not the revision id: merged user saves share a revision)
- [x] Responses that return a board carry `ETag: "<version>"` (GET, PUT, restore, chat with a change); `PUT` with `If-Match` gets 412 if the board changed since (checked in the same `UPDATE`); without `If-Match` the save is unconditional (scripts, tests)
- [x] The AI's change is saved only if the board is unchanged since the chat request started; otherwise the reply says it was not applied. This fixes a lost update: an edit made while the AI was working was overwritten by the AI's save
- [x] `api.ts` tracks each board's version from responses and sends it with every save; on 412 the board is marked conflicted, its queued (stale) saves are skipped, and `KanbanBoard` reloads it and shows a "Board reloaded" notice
- [x] Backend tests: versions, stale save rejected, unconditional save, If-Match formats, merged saves still change the version, restore/chat versions, AI change dropped after a concurrent edit, version 2 migration
- [x] Unit tests: If-Match follows the returned versions, reload and notice on conflict, saving after reload, no stale overwrite while typing, version after restore
- [x] E2E: two tabs; the stale tab's save gets 412, it reloads, then saves normally; the first tab's change is kept

Success criteria: no save silently overwrites a newer board; all tests pass.

Implementation notes:
- The plan said 409; 412 with `If-Match` / `ETag` is the HTTP convention for this.
- dnd-kit renders its own `role="status"` live region, so the notice is found by its name "Board reloaded".
- Verified on the real `pm-data` volume: version 2 migrated to 3.

## Part 18: Checklists and card archive

- [x] Cards gain `checklist` (up to 50 `{id, text, done}`, text 1-200 chars) and `archived` (default false); older boards get the defaults, no migration. The seed card "Design card layout" has a 2-item checklist
- [x] Card dialog: checklist editor (tick, remove, add with Enter or the + button; Enter does not save the card); cards show a "done/total" chip
- [x] Archive replaces delete on cards: archived cards stay in their column's `cardIds` (restoring returns them to their place) but are hidden from columns, counts, filters, label options, board summaries, revisions' card counts and the overview
- [x] "Archived (n)" in the board header opens a dialog that restores cards or deletes them permanently (with confirmation)
- [x] AI operations `archive_card` (used for "archive", "remove" or "delete"), `add_checklist_item`, `set_checklist_item`; `delete_card` only when asked to delete permanently
- [x] Backend tests: fields and validation, archived cards left out of counts and the overview, AI operations and invalid ones; live test adds and ticks checklist items and archives a card (3 of 3 runs)
- [x] Unit tests: archive dialog (empty, list in board order, restore in place, delete/confirm, filters and counts), checklist editor and chip
- [x] E2E: archive, restore and permanent delete across reloads; checklist edit across reload

Success criteria: cards have checklists, and archiving replaces one-click deletion; all tests pass.

Implementation notes:
- The column count has `aria-label="Card count"`: while filtered it reads like a checklist chip ("1/2").
- Playwright's `getByLabel` matches substrings ("Type hierarchy" also matches "Remove Type hierarchy"), so checklist items are matched with `exact: true`.

## Roadmap (after Part 18)

- Part 19: Board sharing: invite members by username (editor / viewer), shared boards in the sidebar and overview, card assignee and an "Assigned to me" filter (needs Part 17)
- Part 20: Admin user management (`is_admin`; list, reset password, disable, delete users) and sign-in rate limiting
- Part 21: Tooling: GitHub Actions for lint and tests; backend coverage (`pytest-cov`, needs approval)

## Open items

- `httpx2`: Starlette deprecated `httpx` for its test client in favor of `httpx2`. Switching was not done (needs user approval to add the package); the warning no longer appears after the Part 8 dependency update, cause not investigated.
