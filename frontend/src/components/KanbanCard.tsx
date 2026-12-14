import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import type { Card } from "@/lib/kanban";
import { CardMeta } from "@/components/CardMeta";
import { ArchiveIcon, PencilIcon } from "@/components/icons";

type KanbanCardProps = {
  card: Card;
  isDone: boolean;
  onArchive: (cardId: string) => void;
  onOpen: (cardId: string) => void;
};

export const KanbanCard = ({ card, isDone, onArchive, onOpen }: KanbanCardProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "group relative cursor-grab rounded-xl border border-[var(--stroke)] bg-white px-3 py-3 shadow-[0_1px_2px_rgba(3,33,71,0.06)] active:cursor-grabbing",
        "transition-shadow duration-150 hover:shadow-[0_6px_16px_rgba(3,33,71,0.10)]",
        isDragging && "opacity-50"
      )}
      {...attributes}
      {...listeners}
      data-testid={`card-${card.id}`}
    >
      {/* Touch screens show the actions all the time, so leave room for them */}
      <h4 className="break-words font-display text-sm font-semibold leading-5 text-[var(--navy-dark)] [@media(hover:none)]:pr-14">
        {card.title}
      </h4>
      {card.details && (
        <p className="mt-1 line-clamp-3 break-words text-[13px] leading-5 text-[var(--gray-text)]">
          {card.details}
        </p>
      )}
      <CardMeta card={card} isDone={isDone} />
      <div className="absolute right-1.5 top-1.5 flex rounded-lg bg-white transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:shadow-[0_1px_4px_rgba(3,33,71,0.12)]">
        <button
          type="button"
          onClick={() => onOpen(card.id)}
          className="rounded-md p-1.5 text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--primary-blue)]"
          aria-label={`Edit ${card.title}`}
          title="Edit"
        >
          <PencilIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onArchive(card.id)}
          className="rounded-md p-1.5 text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--secondary-purple)]"
          aria-label={`Archive ${card.title}`}
          title="Archive"
        >
          <ArchiveIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </article>
  );
};
