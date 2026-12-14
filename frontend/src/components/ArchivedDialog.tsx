import { CloseIcon } from "@/components/icons";
import type { BoardData } from "@/lib/kanban";

type ArchivedDialogProps = {
  board: BoardData;
  onRestore: (cardId: string) => void;
  onDelete: (cardId: string) => void;
  onClose: () => void;
};

export const ArchivedDialog = ({ board, onRestore, onDelete, onClose }: ArchivedDialogProps) => {
  // In board order, with the column each card returns to
  const archived = board.columns.flatMap((column) =>
    column.cardIds
      .map((cardId) => board.cards[cardId])
      .filter((card) => card.archived)
      .map((card) => ({ card, columnTitle: column.title }))
  );

  const handleDelete = (cardId: string, title: string) => {
    if (window.confirm(`Delete "${title}" permanently?`)) {
      onDelete(cardId);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(3,33,71,0.35)] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Archived cards"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="flex max-h-full w-full max-w-md flex-col rounded-3xl bg-white p-6 shadow-[var(--shadow)]"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--navy-dark)]">
              Archived cards
            </h2>
            <p className="text-sm text-[var(--gray-text)]">
              Restored cards return to their column.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            autoFocus
            className="rounded-full p-2 text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {archived.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--gray-text)]">No archived cards.</p>
        ) : (
          <ul className="mt-4 min-h-0 flex-1 divide-y divide-[var(--stroke)] overflow-y-auto">
            {archived.map(({ card, columnTitle }) => (
              <li key={card.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--navy-dark)]">
                    {card.title}
                  </p>
                  <p className="text-xs text-[var(--gray-text)]">{columnTitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRestore(card.id)}
                  aria-label={`Restore ${card.title}`}
                  className="rounded-full border border-[var(--primary-blue)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--primary-blue)] transition hover:bg-[var(--primary-blue)] hover:text-white"
                >
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(card.id, card.title)}
                  aria-label={`Delete ${card.title} permanently`}
                  className="rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--secondary-purple)] transition hover:underline"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
