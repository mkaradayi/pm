# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Currently a frontend-only demo: board state lives in React state and is lost on refresh.

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (`--font-display`) and Manrope (`--font-body`) via `next/font/google`.
- `src/app/page.tsx` - renders `KanbanBoard`.
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus `--surface`, `--stroke`, `--shadow`).
- `src/lib/kanban.ts` - data model and pure logic:
  - `BoardData = { columns: Column[]; cards: Record<string, Card> }`, `Column = { id, title, cardIds }`, `Card = { id, title, details }`
  - `initialData` - seed board with 5 columns and 8 cards
  - `moveCard(columns, activeId, overId)` - reorder within a column or move across columns (drop on card or on column)
  - `createId(prefix)` - random id generator
- `src/components/KanbanBoard.tsx` - owns board state; handles drag (dnd-kit `DndContext`, `PointerSensor` with 6px activation distance, `DragOverlay`), column rename, add card, delete card.
- `src/components/KanbanColumn.tsx` - droppable column; title is an always-editable input (`aria-label="Column title"`); renders sortable cards and `NewCardForm`.
- `src/components/KanbanCard.tsx` - sortable card with a "Remove" button. No editing of existing cards yet.
- `src/components/KanbanCardPreview.tsx` - card rendered in the drag overlay.
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required, details optional).

## Test hooks

- `data-testid="column-<columnId>"` on columns, `data-testid="card-<cardId>"` on cards.

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/lib/kanban.test.ts` (moveCard), `src/components/KanbanBoard.test.tsx` (render, rename, add/remove). Run `npm run test:unit`.
- E2E (Playwright, Chromium): `tests/kanban.spec.ts` (load, add card, drag between columns). `playwright.config.ts` starts `npm run dev` on 127.0.0.1:3000. Run `npm run test:e2e`.

## Notes

- `next.config.ts` is empty; static export is not yet configured.
- `next/font/google` downloads fonts at build time (requires network during build).
