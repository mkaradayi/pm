import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/icons";
import { listRevisions, restoreRevision, type RevisionSummary } from "@/lib/api";
import { plural, type BoardData } from "@/lib/kanban";

type HistoryDialogProps = {
  boardId: number;
  onRestored: (board: BoardData) => void;
  onClose: () => void;
};

const SOURCE_LABELS: Record<RevisionSummary["source"], string> = {
  create: "Board created",
  user: "Edited",
  ai: "AI change",
  restore: "Restored",
};

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export const HistoryDialog = ({ boardId, onRestored, onClose }: HistoryDialogProps) => {
  const [revisions, setRevisions] = useState<RevisionSummary[] | null>(null);

  useEffect(() => {
    listRevisions(boardId).then(setRevisions);
  }, [boardId]);

  const handleRestore = async (revision: RevisionSummary) => {
    if (!window.confirm(`Restore the board as it was on ${formatTime(revision.createdAt)}?`)) {
      return;
    }
    onRestored(await restoreRevision(boardId, revision.id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(3,33,71,0.35)] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="History"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="flex max-h-full w-full max-w-md flex-col rounded-3xl bg-white p-6 shadow-[var(--shadow)]"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--navy-dark)]">
              History
            </h2>
            <p className="text-sm text-[var(--gray-text)]">
              The last 50 versions of this board.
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

        {revisions === null ? (
          <p className="mt-4 text-sm text-[var(--gray-text)]">Loading...</p>
        ) : (
          <ol className="mt-4 min-h-0 flex-1 divide-y divide-[var(--stroke)] overflow-y-auto">
            {revisions.map((revision, index) => (
              <li key={revision.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--navy-dark)]">
                    {SOURCE_LABELS[revision.source]}
                  </p>
                  <p className="text-xs text-[var(--gray-text)]">
                    {formatTime(revision.createdAt)} - {plural(revision.cardCount, "card")}
                  </p>
                </div>
                {index === 0 ? (
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)]">
                    Current
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRestore(revision)}
                    className="rounded-full border border-[var(--secondary-purple)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--secondary-purple)] transition hover:bg-[var(--secondary-purple)] hover:text-white"
                  >
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
