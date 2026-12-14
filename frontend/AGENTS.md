# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) and served by the FastAPI backend inside Docker. The board is loaded from and saved to the backend (`/api/board`).

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (`--font-display`) and Manrope (`--font-body`) via `next/font/google`.
- `src/app/page.tsx` - client component; checks the session via `/api/me` and shows `LoginForm` or `KanbanBoard` (with logout).
- `src/lib/api.ts` - backend calls: `getMe`, `login`, `logout`, `getBoard`, `saveBoard` (saves are queued so they reach the server in order), `sendChat(message, history)` (waits for pending saves so the AI sees the latest board).
- `src/components/LoginForm.tsx` - username/password form; shows an error on failed login.
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus `--surface`, `--column`, `--stroke`, `--stroke-strong`, `--shadow`).
- `src/lib/kanban.ts` - data model and pure logic:
  - `BoardData = { columns: Column[]; cards: Record<string, Card> }`, `Column = { id, title, cardIds }`, `Card = { id, title, details }`
  - `moveCard(columns, activeId, overId)` - reorder within a column or move across columns (drop on card or on column)
  - `createId(prefix)` - random id generator
- `src/components/KanbanBoard.tsx` - owns board state and whether the chat is open; full-viewport layout: a compact header (title, card count, AI Assistant and Log out buttons, `onLogout` prop) above a horizontal row of columns that share the width (min 240px each, the row scrolls sideways when narrower); loads the board on mount (shows a loading state) and saves the full board after every change; handles drag (dnd-kit `DndContext`, `PointerSensor` with 6px activation distance, `DragOverlay`), column rename, add, edit and delete card.
- `src/components/ChatSidebar.tsx` - AI chat panel (`isOpen`, `onClose` props; stays mounted so history survives closing): beside the board on `lg` screens, an overlay below that; icon Close and Send buttons (`aria-label`); messages, a loading indicator, an error message, and an input with a Send button; AI replies are rendered as markdown (`react-markdown` + `remark-gfm`, styled by `.chat-markdown` in `globals.css`); history is kept in state and sent with each message; a returned board is passed to `onBoardChange` (`KanbanBoard` sets its state without saving, since the backend already saved it).
- `src/components/KanbanColumn.tsx` - droppable column; header row with an always-editable title input (`aria-label="Column title"`) and card count; the card list scrolls inside the column and ends with `NewCardForm`.
- `src/components/KanbanCard.tsx` - sortable card with pencil and trash icon buttons (`aria-label` "Edit <title>" / "Delete <title>") in the top-right corner, shown on hover/focus (always on touch screens); edit opens an inline title/details form with Save/Cancel (dragging is disabled while editing).
- `src/components/icons.tsx` - inline SVG icons (no icon package).
- `src/components/KanbanCardPreview.tsx` - card rendered in the drag overlay.
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required, details optional).

## Test helpers

- `src/test/board.ts` - `sampleBoard`, same as the backend's default board.
- `src/test/api.ts` - `mockApi()` stubs `fetch` with a fake backend (chat response and status configurable) and exposes `savedBoards()` and `chatRequests()`.

## Test hooks

- `data-testid="column-<columnId>"` on columns, `data-testid="card-<cardId>"` on cards.

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (load, and each action renders and saves the expected board), `src/app/page.test.tsx` (sign in/out flow, fetch mocked), `src/components/ChatSidebar.test.tsx` (messages, history, board update, error). Run `npm run test:unit`.
- E2E (Playwright, Chromium): `tests/auth.spec.ts` (login, wrong password, reload, logout) and `tests/kanban.spec.ts` (each action persists across reload and logout/login), `tests/chat.spec.ts` (live AI adds a card; skipped when the project `.env` has no `OPENROUTER_API_KEY`). Each test signs in and resets the board to `sampleBoard` via `tests/helpers.ts`; runs with one worker since tests share a board. Note: running e2e overwrites the `user` board. Runs against the Docker container at http://localhost:8000, so start it first with `scripts/start.*`. Run `npm run test:e2e`.

## Notes

- `next/font/google` downloads fonts at build time (requires network during build).
