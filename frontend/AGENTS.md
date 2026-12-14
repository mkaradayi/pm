# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) and served by the FastAPI backend inside Docker. Boards are loaded from and saved to the backend (`/api/boards`).

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (`--font-display`) and Manrope (`--font-body`) via `next/font/google`.
- `src/app/page.tsx` - client component; checks the session via `/api/me` and shows `LoginForm` or `Workspace`.
- `src/lib/api.ts` - backend calls: `getMe`, `login`, `register`, `logout`, `changePassword`, `deleteAccount` (the account calls return an error message or null / ok flag), `listRevisions`, `restoreRevision` (both wait for pending saves), `getOverview`, `listBoards`, `createBoard`, `renameBoard`, `deleteBoard`, `getBoard(id)`, `saveBoard(id, board)` (saves are queued so they reach the server in order; each sends `If-Match` with the board's version from the last response, and a 412 rejects with `BoardChangedError` and skips that board's queued saves until `getBoard` reloads it), `sendChat(boardId, message, history)` (waits for pending saves so the AI sees the latest board).
- `src/components/LoginForm.tsx` - username/password form that toggles between "Sign in" and "Create account"; shows errors.
- `src/components/Workspace.tsx` - signed-in shell: loads the board list, keeps the selection (a board id or `"overview"`, remembered in `localStorage` under `pm-selected-board`), handles create/rename/delete (delete asks `window.confirm`), renders `BoardsSidebar`, the selected `KanbanBoard` (keyed by id) or `Overview`, and `AccountDialog`; a menu bar with an "Open menu" button below `md`.
- `src/components/BoardsSidebar.tsx` - `nav` "Boards": "Overview" button, board list (selected has `aria-current="page"`), "New board" button, per-board "Rename <name>" / "Delete <name>" icon buttons (delete hidden for the only board), inline name input (Enter saves, Escape or blur cancels), account button and Log out; fixed overlay below `md`.
- `src/components/Overview.tsx` - loads `/api/overview` on mount: stat tiles (Boards, Cards, Overdue), board tiles (`aria-label` "Open <name>"; card count, % done, per-column counts), and the "Overdue" / "Due in the next 7 days" regions whose items open the card's board.
- `src/components/AccountDialog.tsx` - `role="dialog"` "Account": change password (status message) and delete account (password confirm); closes on backdrop, Close or Escape.
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus `--surface`, `--column`, `--stroke`, `--stroke-strong`, `--shadow`).
- `src/lib/kanban.ts` - data model and pure logic:
  - `BoardData = { columns: Column[]; cards: Record<string, Card> }`, `Column = { id, title, cardIds }`, `Card = { id, title, details, priority, dueDate, labels, checklist, archived }`, `ChecklistItem = { id, text, done }`
  - `CardFilter`, `EMPTY_FILTER`, `isFilterActive`, `matchesFilter(card, filter, isDone)`, `boardLabels(board)`
  - `activeCardCount(board)` (not archived), `isDueSoon(dueDate, today, days = 7)`, `plural(count, word)`
  - `newCard`, `PRIORITIES`, `DONE_COLUMN_ID`, `today()`, `isOverdue`, `formatDueDate`, `parseLabels` (comma-separated, unique, capped to the backend limits)
  - `moveCard(columns, activeId, overId)` - reorder within a column or move across columns (drop on card or on column)
  - `createId(prefix)` - random id generator
- `src/components/KanbanBoard.tsx` - props `boardId`, `name`; owns board state and whether the chat is open; fills its parent: a compact header (board name as `h1`, card count, AI Assistant button) above a horizontal row of columns that share the width (min 240px each, the row scrolls sideways when narrower); loads the board on mount (shows a loading state) and saves the full board after every change; tracks which card's `CardDialog` is open, whether `HistoryDialog` is open, the AI undo revision (cleared by any manual change), and the "Board reloaded" notice (`role="status"`, shown when a save gets `BoardChangedError`; the board is reloaded) and the current `CardFilter` (not saved; only rendering is filtered, the saved board never is); handles drag (dnd-kit `DndContext`, `PointerSensor` with 6px activation distance, `DragOverlay`), column rename, add, edit and delete card.
- `src/components/ChatSidebar.tsx` - AI chat panel (`isOpen`, `onClose` props; stays mounted so history survives closing): beside the board on `lg` screens, an overlay below that; icon Close and Send buttons (`aria-label`); messages, a loading indicator, an error message, and an input with a Send button; AI replies are rendered as markdown (`react-markdown` + `remark-gfm`, styled by `.chat-markdown` in `globals.css`); history is kept in state and sent with each message; a returned board is passed to `onBoardChange(board, undoRevisionId)` (`KanbanBoard` sets its state without saving, since the backend already saved it); shows "Undo AI change" while `canUndo`.
- `src/components/KanbanColumn.tsx` - droppable column; header row with an always-editable title input (`aria-label="Column title"`) and card count (`aria-label="Card count"`; active cards, `visible/total` while filtered); shows "No matching cards" when a filter hides all its cards; the card list scrolls inside the column and ends with `NewCardForm`.
- `src/components/KanbanCard.tsx` - sortable card (title, details clamped to 3 lines, `CardMeta`) with pencil and archive icon buttons (`aria-label` "Edit <title>" / "Archive <title>") in the top-right corner, shown on hover/focus (always on touch screens); edit opens `CardDialog`. The card itself is `role="button"` (dnd-kit), so match its buttons by exact name.
- `src/components/ArchivedDialog.tsx` - `role="dialog"` "Archived cards" (from the header's "Archived (n)" button): archived cards in board order with their column, "Restore <title>" and "Delete <title> permanently" (`window.confirm`).
- `src/components/HistoryDialog.tsx` - `role="dialog"` "History" (opened by the board header's History button): revisions newest first ("Current" on the newest), Restore asks `window.confirm`.
- `src/components/FilterBar.tsx` - `role="search"`: "Search cards" input, "Filter by priority" and "Filter by label" selects, "Overdue" toggle (`aria-pressed`; match it by exact name since cards are buttons whose names contain "Overdue"), "Clear filters" when a filter is active.
- `src/components/CardMeta.tsx` - priority badge, due date ("Overdue" unless in the Done column), checklist progress (`title="Checklist"`, "done/total") and label chips.
- `src/components/CardDialog.tsx` - `role="dialog"` "Edit card" form: Title, Details, Priority (select), Due date (date input), Labels (comma-separated), Checklist (checkbox per item labelled by its text, "Remove <text>", "New checklist item" input where Enter adds, "Add item"); closes on Cancel, Close, backdrop or Escape.
- `src/components/icons.tsx` - inline SVG icons (no icon package).
- `src/components/KanbanCardPreview.tsx` - card rendered in the drag overlay.
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required, details optional).

## Test helpers

- `src/test/board.ts` - `sampleBoard`, same as the backend's default board.
- `src/test/api.ts` - `mockApi()` stubs `fetch` with a stateful fake backend (boards in memory: "My Board" id 1 is `sampleBoard`, `extraBoards` adds empty ones; every password is `password`, username `taken` is taken; `/api/overview` is computed with the backend's rules, so keep them in step; chat response and status configurable) keeps board versions (ETag / If-Match / 412 like the backend) and exposes `changeElsewhere(id, change)` (another tab saves), `callsTo(pattern, method)`, `savedBoards()` and `chatRequests()` (with `url`).

## Test hooks

- `data-testid="column-<columnId>"` on columns, `data-testid="card-<cardId>"` on cards.

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (load, and each action renders and saves the expected board), `src/app/page.test.tsx` (sign in/out, sign up, account deletion), `src/components/Workspace.test.tsx` (boards), `src/components/AccountDialog.test.tsx`, `src/components/ChatSidebar.test.tsx` (messages, history, board update, error). Run `npm run test:unit`; add `-- --coverage` for a coverage report of `src/`.
- E2E (Playwright, Chromium, parallel): `tests/helpers.ts` exports a `test` whose `username` fixture signs up a fresh user (password `PASSWORD`), opens their seeded board and deletes the account afterwards; tests that use it never share data. Specs: `auth.spec.ts`, `account.spec.ts`, `boards.spec.ts`, `kanban.spec.ts` (each action persists across reload and sign out/in), `filters.spec.ts`, `overview.spec.ts`, `history.spec.ts`, `concurrency.spec.ts` (two tabs), `chat.spec.ts` (live AI; skipped when the project `.env` has no `OPENROUTER_API_KEY`). Next.js renders an empty `role="alert"` route announcer, so filter alerts by text. Runs against the Docker container at http://localhost:8000, so start it first with `scripts/start.*`. Run `npm run test:e2e`.

## Notes

- `next/font/google` downloads fonts at build time (requires network during build).
