import { useState, type FormEvent } from "react";
import { CloseIcon } from "@/components/icons";
import { parseLabels, PRIORITIES, type Card, type Priority } from "@/lib/kanban";

type CardDialogProps = {
  card: Card;
  onSave: (card: Card) => void;
  onClose: () => void;
};

const inputClass =
  "w-full rounded-xl border border-[var(--stroke-strong)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";

const labelClass =
  "mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]";

export const CardDialog = ({ card, onSave, onClose }: CardDialogProps) => {
  const [title, setTitle] = useState(card.title);
  const [details, setDetails] = useState(card.details);
  const [priority, setPriority] = useState(card.priority ?? "");
  const [dueDate, setDueDate] = useState(card.dueDate ?? "");
  const [labels, setLabels] = useState(card.labels.join(", "));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    onSave({
      ...card,
      title: title.trim(),
      details: details.trim(),
      priority: (priority || null) as Priority | null,
      dueDate: dueDate || null,
      labels: parseLabels(labels),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(3,33,71,0.35)] p-4"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Edit card"
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="max-h-full w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-[var(--shadow)]"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[var(--navy-dark)]">
            Edit card
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div>
          <label htmlFor="card-title" className={labelClass}>
            Title
          </label>
          <input
            id="card-title"
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={`${inputClass} font-medium`}
            required
          />
        </div>
        <div>
          <label htmlFor="card-details" className={labelClass}>
            Details
          </label>
          <textarea
            id="card-details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            rows={4}
            className={`${inputClass} resize-y`}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="card-priority" className={labelClass}>
              Priority
            </label>
            <select
              id="card-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className={inputClass}
            >
              <option value="">None</option>
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {value[0].toUpperCase() + value.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="card-due" className={labelClass}>
              Due date
            </label>
            <input
              id="card-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label htmlFor="card-labels" className={labelClass}>
            Labels
          </label>
          <input
            id="card-labels"
            value={labels}
            onChange={(event) => setLabels(event.target.value)}
            placeholder="design, research"
            className={inputClass}
          />
          <p className="mt-1 text-xs text-[var(--gray-text)]">Separate labels with commas.</p>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-full bg-[var(--secondary-purple)] px-5 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
};
