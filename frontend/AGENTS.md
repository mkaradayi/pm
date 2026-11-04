# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) and served by the FastAPI backend inside Docker. Board state currently lives in React state and is lost on refresh.

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (`--font-display`) and Manrope (`--font-body`) via `next/font/google`.
- `src/app/page.tsx` - client component; checks the session via `/api/me` and shows `LoginForm` or `KanbanBoard` (with logout).
- `src/lib/api.ts` - backend calls: `getMe`, `login`, `logout`.
- `src/components/LoginForm.tsx` - username/password form; shows an error on failed login.
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus `--surface`, `--stroke`, `--shadow`).
- `src/lib/kanban.ts` - data model and pure logic:
  - `BoardData = { columns: Column[]; cards: Record<string, Card> }`, `Column = { id, title, cardIds }`, `Card = { id, title, details }`
  - `initialData` - seed board with 5 columns and 8 cards
  - `moveCard(columns, activeId, overId)` - reorder within a column or move across columns (drop on card or on column)
  - `createId(prefix)` - random id generator
- `src/components/KanbanBoard.tsx` - owns board state; has a Log out button (`onLogout` prop); handles drag (dnd-kit `DndContext`, `PointerSensor` with 6px activation distance, `DragOverlay`), column rename, add, edit and delete card.
- `src/components/KanbanColumn.tsx` - droppable column; title is an always-editable input (`aria-label="Column title"`); renders sortable cards and `NewCardForm`.
- `src/components/KanbanCard.tsx` - sortable card with "Edit" (inline title/details form with Save/Cancel; dragging is disabled while editing) and "Remove" buttons.
- `src/components/KanbanCardPreview.tsx` - card rendered in the drag overlay.
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required, details optional).

## Test hooks

- `data-testid="column-<columnId>"` on columns, `data-testid="card-<cardId>"` on cards.

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (render, rename, add/remove, edit/cancel), `src/app/page.test.tsx` (sign in/out flow, fetch mocked). Run `npm run test:unit`.
- E2E (Playwright, Chromium): `tests/auth.spec.ts` (login, wrong password, reload, logout) and `tests/kanban.spec.ts` (load, rename, add, edit, delete, drag; signs in first via `tests/helpers.ts`). Runs against the Docker container at http://localhost:8000, so start it first with `scripts/start.*`. Run `npm run test:e2e`.

## Notes

- `next/font/google` downloads fonts at build time (requires network during build).
