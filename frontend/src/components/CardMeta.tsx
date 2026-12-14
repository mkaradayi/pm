import clsx from "clsx";
import { CheckIcon } from "@/components/icons";
import { formatDueDate, isOverdue, type Card } from "@/lib/kanban";

const priorityClass = {
  high: "bg-[var(--secondary-purple)] text-white",
  medium: "bg-[var(--accent-yellow)] text-[var(--navy-dark)]",
  low: "bg-[var(--surface)] text-[var(--primary-blue)]",
};

type CardMetaProps = {
  card: Card;
  // Finished cards are never shown as overdue
  isDone?: boolean;
};

// Priority, due date and labels of a card; renders nothing when none are set
export const CardMeta = ({ card, isDone = false }: CardMetaProps) => {
  const total = card.checklist.length;
  if (!card.priority && !card.dueDate && card.labels.length === 0 && total === 0) {
    return null;
  }
  const overdue = !isDone && isOverdue(card.dueDate);
  const done = card.checklist.filter((item) => item.done).length;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      {card.priority && (
        <span
          className={clsx(
            "rounded-full px-2 py-0.5 uppercase tracking-wide",
            priorityClass[card.priority]
          )}
        >
          {card.priority}
        </span>
      )}
      {card.dueDate && (
        <span
          className={clsx(
            "rounded-full border px-2 py-0.5",
            overdue
              ? "border-[var(--secondary-purple)] text-[var(--secondary-purple)]"
              : "border-[var(--stroke-strong)] text-[var(--gray-text)]"
          )}
          title={overdue ? "Overdue" : "Due date"}
        >
          {overdue ? "Overdue " : "Due "}
          {formatDueDate(card.dueDate)}
        </span>
      )}
      {total > 0 && (
        <span
          className={clsx(
            "flex items-center gap-1 rounded-full px-2 py-0.5",
            done === total
              ? "bg-[var(--navy-dark)] text-white"
              : "bg-[var(--surface)] text-[var(--navy-dark)]"
          )}
          title="Checklist"
        >
          <CheckIcon className="h-3 w-3" />
          {done}/{total}
        </span>
      )}
      {card.labels.map((label) => (
        <span
          key={label}
          className="rounded-full bg-[rgba(32,157,215,0.12)] px-2 py-0.5 text-[var(--primary-blue)]"
        >
          {label}
        </span>
      ))}
    </div>
  );
};
