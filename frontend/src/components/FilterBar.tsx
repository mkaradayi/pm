import clsx from "clsx";
import { EMPTY_FILTER, isFilterActive, PRIORITIES, type CardFilter, type Priority } from "@/lib/kanban";

type FilterBarProps = {
  filter: CardFilter;
  labels: string[];
  onChange: (filter: CardFilter) => void;
};

const controlClass =
  "rounded-full border border-[var(--stroke-strong)] bg-white px-3 py-1.5 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";

export const FilterBar = ({ filter, labels, onChange }: FilterBarProps) => {
  const set = (changes: Partial<CardFilter>) => onChange({ ...filter, ...changes });

  return (
    <div role="search" className="flex flex-wrap items-center gap-2">
      <input
        type="search"
        value={filter.text}
        onChange={(event) => set({ text: event.target.value })}
        aria-label="Search cards"
        placeholder="Search cards..."
        className={clsx(controlClass, "w-48")}
      />
      <select
        value={filter.priority}
        onChange={(event) => set({ priority: event.target.value as Priority | "" })}
        aria-label="Filter by priority"
        className={controlClass}
      >
        <option value="">Any priority</option>
        {PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {priority[0].toUpperCase() + priority.slice(1)}
          </option>
        ))}
      </select>
      <select
        value={filter.label}
        onChange={(event) => set({ label: event.target.value })}
        aria-label="Filter by label"
        className={controlClass}
      >
        <option value="">Any label</option>
        {labels.map((label) => (
          <option key={label} value={label}>
            {label}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-pressed={filter.overdueOnly}
        onClick={() => set({ overdueOnly: !filter.overdueOnly })}
        className={clsx(
          "rounded-full border px-3 py-1.5 text-sm font-semibold transition",
          filter.overdueOnly
            ? "border-[var(--secondary-purple)] bg-[var(--secondary-purple)] text-white"
            : "border-[var(--stroke-strong)] text-[var(--gray-text)] hover:text-[var(--navy-dark)]"
        )}
      >
        Overdue
      </button>
      {isFilterActive(filter) && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTER)}
          className="px-2 py-1.5 text-sm font-semibold text-[var(--primary-blue)] hover:underline"
        >
          Clear filters
        </button>
      )}
    </div>
  );
};
