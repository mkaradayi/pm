import { useEffect, useState } from "react";
import clsx from "clsx";
import { getOverview, type DueCard, type Overview as OverviewData } from "@/lib/api";
import { formatDueDate, isDueSoon, isOverdue, plural } from "@/lib/kanban";

type OverviewProps = {
  onOpenBoard: (id: number) => void;
};

const sectionTitle =
  "text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]";

const Stat = ({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) => (
  <div className="rounded-2xl border border-[var(--stroke)] bg-white px-5 py-4">
    <p className={sectionTitle}>{label}</p>
    <p
      className={clsx(
        "mt-1 font-display text-3xl font-semibold",
        highlight ? "text-[var(--secondary-purple)]" : "text-[var(--navy-dark)]"
      )}
    >
      {value}
    </p>
  </div>
);

type DueListProps = {
  title: string;
  cards: DueCard[];
  empty: string;
  overdue?: boolean;
  onOpenBoard: (id: number) => void;
};

const DueList = ({ title, cards, empty, overdue = false, onOpenBoard }: DueListProps) => (
  <section aria-label={title} className="space-y-2">
    <h2 className={sectionTitle}>
      {title} ({cards.length})
    </h2>
    {cards.length === 0 ? (
      <p className="text-sm text-[var(--gray-text)]">{empty}</p>
    ) : (
      <ul className="divide-y divide-[var(--stroke)] rounded-2xl border border-[var(--stroke)] bg-white">
        {cards.map((card) => (
          <li key={`${card.boardId}-${card.cardId}`}>
            <button
              type="button"
              onClick={() => onOpenBoard(card.boardId)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--surface)]"
            >
              <span
                className={clsx(
                  "w-24 shrink-0 text-sm font-semibold",
                  overdue ? "text-[var(--secondary-purple)]" : "text-[var(--primary-blue)]"
                )}
              >
                {formatDueDate(card.dueDate)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-[var(--navy-dark)]">
                  {card.title}
                </span>
                <span className="block truncate text-xs text-[var(--gray-text)]">
                  {card.boardName} / {card.columnTitle}
                </span>
              </span>
              {card.priority && (
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--gray-text)]">
                  {card.priority}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    )}
  </section>
);

export const Overview = ({ onOpenBoard }: OverviewProps) => {
  const [data, setData] = useState<OverviewData | null>(null);

  useEffect(() => {
    getOverview().then(setData);
  }, []);

  if (!data) {
    return (
      <p className="p-12 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
        Loading overview...
      </p>
    );
  }

  const overdue = data.dueCards.filter((card) => isOverdue(card.dueDate));
  const dueSoon = data.dueCards.filter((card) => isDueSoon(card.dueDate));
  const totalCards = data.boards.reduce((sum, board) => sum + board.cardCount, 0);

  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <header className="flex items-center gap-4 border-b border-[var(--stroke)] bg-white/80 px-6 py-4">
        <span className="h-9 w-1.5 rounded-full bg-[var(--accent-yellow)]" />
        <div>
          <h1 className="font-display text-2xl font-semibold leading-tight text-[var(--navy-dark)]">
            Overview
          </h1>
          <p className="text-xs text-[var(--gray-text)]">All your boards at a glance</p>
        </div>
      </header>

      <div className="space-y-8 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Boards" value={data.boards.length} />
          <Stat label="Cards" value={totalCards} />
          <Stat label="Overdue" value={overdue.length} highlight={overdue.length > 0} />
        </div>

        <section aria-label="Board summaries" className="space-y-2">
          <h2 className={sectionTitle}>Boards</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.boards.map((board) => {
              const done = board.columns.at(-1)?.cardCount ?? 0;
              const percent = board.cardCount ? Math.round((done / board.cardCount) * 100) : 0;
              return (
                <button
                  key={board.id}
                  type="button"
                  onClick={() => onOpenBoard(board.id)}
                  aria-label={`Open ${board.name}`}
                  className="space-y-3 rounded-2xl border border-[var(--stroke)] bg-white p-5 text-left transition hover:shadow-[var(--shadow)]"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="truncate font-display text-lg font-semibold text-[var(--navy-dark)]">
                      {board.name}
                    </h3>
                    <span className="shrink-0 text-xs text-[var(--gray-text)]">
                      {plural(board.cardCount, "card")}
                    </span>
                  </div>
                  <div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--surface)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-yellow)]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-[var(--gray-text)]">{percent}% done</p>
                  </div>
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    {board.columns.map((column) => (
                      <li key={column.id} className="flex justify-between gap-2">
                        <span className="truncate text-[var(--gray-text)]">{column.title}</span>
                        <span className="font-semibold text-[var(--navy-dark)]">
                          {column.cardCount}
                        </span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-2">
          <DueList
            title="Overdue"
            cards={overdue}
            empty="Nothing is overdue."
            overdue
            onOpenBoard={onOpenBoard}
          />
          <DueList
            title="Due in the next 7 days"
            cards={dueSoon}
            empty="Nothing is due this week."
            onOpenBoard={onOpenBoard}
          />
        </div>
      </div>
    </div>
  );
};
