import { useState, type FormEvent } from "react";
import clsx from "clsx";
import type { BoardSummary } from "@/lib/api";
import {
  BoardIcon,
  ChartIcon,
  CloseIcon,
  LogoutIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
} from "@/components/icons";

type BoardsSidebarProps = {
  boards: BoardSummary[];
  // A board id, or "overview"
  selected: number | "overview";
  username: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (selected: number | "overview") => void;
  onCreate: (name: string) => void;
  onRename: (id: number, name: string) => void;
  onDelete: (id: number) => void;
  onOpenAccount: () => void;
  onLogout: () => void;
};

type NameFormProps = {
  label: string;
  initial?: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
};

// Inline name input: Enter saves, Escape cancels
const NameForm = ({ label, initial = "", onSubmit, onCancel }: NameFormProps) => {
  const [name, setName] = useState(initial);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim()) {
      onSubmit(name.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="px-2 py-1">
      <input
        autoFocus
        value={name}
        maxLength={60}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onCancel()}
        onBlur={onCancel}
        aria-label={label}
        placeholder="Board name"
        className="w-full rounded-lg border border-[var(--primary-blue)] bg-white px-2.5 py-1.5 text-sm text-[var(--navy-dark)] outline-none"
      />
    </form>
  );
};

const iconButton =
  "rounded-md p-1 text-[var(--gray-text)] transition hover:bg-white hover:text-[var(--navy-dark)]";

export const BoardsSidebar = ({
  boards,
  selected,
  username,
  isOpen,
  onClose,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onOpenAccount,
  onLogout,
}: BoardsSidebarProps) => {
  const [isCreating, setIsCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);

  return (
    <nav
      aria-label="Boards"
      className={clsx(
        "fixed inset-y-0 left-0 z-50 w-64 shrink-0 flex-col border-r border-[var(--stroke)] bg-[var(--surface)] md:static md:flex",
        isOpen ? "flex shadow-[var(--shadow)]" : "hidden"
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--accent-yellow)] px-4 py-4">
        <p className="font-display text-lg font-semibold text-[var(--navy-dark)]">
          Kanban Studio
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className={clsx(iconButton, "md:hidden")}
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="px-2 pt-3">
        <button
          type="button"
          onClick={() => onSelect("overview")}
          aria-current={selected === "overview" ? "page" : undefined}
          className={clsx(
            "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition",
            selected === "overview"
              ? "bg-white font-semibold text-[var(--navy-dark)] shadow-[0_1px_2px_rgba(3,33,71,0.08)]"
              : "text-[var(--gray-text)] hover:bg-white/70 hover:text-[var(--navy-dark)]"
          )}
        >
          <ChartIcon
            className={clsx("h-4 w-4", selected === "overview" && "text-[var(--primary-blue)]")}
          />
          Overview
        </button>
      </div>

      <div className="flex items-center justify-between px-4 pb-1 pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
          Boards
        </p>
        <button
          type="button"
          onClick={() => setIsCreating(true)}
          aria-label="New board"
          title="New board"
          className={iconButton}
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      </div>

      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {boards.map((board) =>
          renamingId === board.id ? (
            <li key={board.id}>
              <NameForm
                label="Board name"
                initial={board.name}
                onSubmit={(name) => {
                  setRenamingId(null);
                  onRename(board.id, name);
                }}
                onCancel={() => setRenamingId(null)}
              />
            </li>
          ) : (
            <li key={board.id} className="group relative">
              <button
                type="button"
                onClick={() => onSelect(board.id)}
                aria-current={board.id === selected ? "page" : undefined}
                className={clsx(
                  "flex w-full items-center gap-2 rounded-lg px-3 py-2 pr-16 text-left text-sm transition",
                  board.id === selected
                    ? "bg-white font-semibold text-[var(--navy-dark)] shadow-[0_1px_2px_rgba(3,33,71,0.08)]"
                    : "text-[var(--gray-text)] hover:bg-white/70 hover:text-[var(--navy-dark)]"
                )}
              >
                <BoardIcon
                  className={clsx(
                    "h-4 w-4 shrink-0",
                    board.id === selected && "text-[var(--primary-blue)]"
                  )}
                />
                <span className="truncate">{board.name}</span>
              </button>
              <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
                <button
                  type="button"
                  onClick={() => setRenamingId(board.id)}
                  aria-label={`Rename ${board.name}`}
                  title="Rename"
                  className={iconButton}
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                </button>
                {boards.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDelete(board.id)}
                    aria-label={`Delete ${board.name}`}
                    title="Delete"
                    className={iconButton}
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </li>
          )
        )}
        {isCreating && (
          <li>
            <NameForm
              label="New board name"
              onSubmit={(name) => {
                setIsCreating(false);
                onCreate(name);
              }}
              onCancel={() => setIsCreating(false)}
            />
          </li>
        )}
      </ul>

      <div className="space-y-1 border-t border-[var(--stroke)] p-2">
        <button
          type="button"
          onClick={onOpenAccount}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--navy-dark)] transition hover:bg-white"
        >
          <UserIcon className="h-4 w-4 text-[var(--primary-blue)]" />
          <span className="truncate">{username}</span>
          <span className="ml-auto text-xs text-[var(--gray-text)]">Account</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--gray-text)] transition hover:bg-white hover:text-[var(--navy-dark)]"
        >
          <LogoutIcon className="h-4 w-4" />
          Log out
        </button>
      </div>
    </nav>
  );
};
