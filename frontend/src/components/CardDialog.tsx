import { useState, type FormEvent } from "react";
import { CloseIcon, PlusIcon } from "@/components/icons";
import {
  createId,
  parseLabels,
  PRIORITIES,
  type Card,
  type ChecklistItem,
  type Priority,
} from "@/lib/kanban";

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
  const [checklist, setChecklist] = useState<ChecklistItem[]>(card.checklist);
  const [newItem, setNewItem] = useState("");

  const addItem = () => {
    const text = newItem.trim().slice(0, 200);
    if (text) {
      setChecklist([...checklist, { id: createId("item"), text, done: false }]);
      setNewItem("");
    }
  };

  const toggleItem = (id: string) =>
    setChecklist(
      checklist.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );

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
      checklist,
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

        <div>
          <p className={labelClass}>
            Checklist
            {checklist.length > 0 &&
              ` (${checklist.filter((item) => item.done).length}/${checklist.length})`}
          </p>
          <ul className="space-y-1">
            {checklist.map((item) => (
              <li key={item.id} className="group flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => toggleItem(item.id)}
                  aria-label={item.text}
                  className="h-4 w-4 accent-[var(--secondary-purple)]"
                />
                <span
                  className={
                    item.done
                      ? "flex-1 text-sm text-[var(--gray-text)] line-through"
                      : "flex-1 text-sm text-[var(--navy-dark)]"
                  }
                >
                  {item.text}
                </span>
                <button
                  type="button"
                  onClick={() => setChecklist(checklist.filter((i) => i.id !== item.id))}
                  aria-label={`Remove ${item.text}`}
                  className="rounded-md p-1 text-[var(--gray-text)] transition hover:text-[var(--secondary-purple)]"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {checklist.length < 50 && (
            <div className="mt-2 flex gap-2">
              <input
                value={newItem}
                onChange={(event) => setNewItem(event.target.value)}
                onKeyDown={(event) => {
                  // Enter adds the item instead of saving the card
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addItem();
                  }
                }}
                aria-label="New checklist item"
                placeholder="Add an item"
                className={inputClass}
              />
              <button
                type="button"
                onClick={addItem}
                aria-label="Add item"
                className="shrink-0 rounded-xl border border-[var(--stroke-strong)] px-3 text-[var(--primary-blue)] transition hover:bg-[var(--surface)]"
              >
                <PlusIcon className="h-4 w-4" />
              </button>
            </div>
          )}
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
