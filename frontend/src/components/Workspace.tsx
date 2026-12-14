"use client";

import { useEffect, useState } from "react";
import { AccountDialog } from "@/components/AccountDialog";
import { BoardsSidebar } from "@/components/BoardsSidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { MenuIcon } from "@/components/icons";
import { Overview } from "@/components/Overview";
import {
  createBoard,
  deleteBoard,
  listBoards,
  renameBoard,
  type BoardSummary,
} from "@/lib/api";

// Remembers the last opened board (or "overview") in this browser
const SELECTED_KEY = "pm-selected-board";

type Selected = number | "overview";

type WorkspaceProps = {
  username: string;
  onLogout: () => void;
  onAccountDeleted: () => void;
};

export const Workspace = ({ username, onLogout, onAccountDeleted }: WorkspaceProps) => {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  useEffect(() => {
    listBoards().then((loaded) => {
      const remembered = localStorage.getItem(SELECTED_KEY);
      setBoards(loaded);
      if (remembered === "overview") {
        setSelected("overview");
      } else {
        const id = Number(remembered);
        setSelected(loaded.some((board) => board.id === id) ? id : loaded[0].id);
      }
    });
  }, []);

  if (!boards || selected === null) {
    return (
      <p className="p-12 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
        Loading boards...
      </p>
    );
  }

  const select = (next: Selected) => {
    localStorage.setItem(SELECTED_KEY, String(next));
    setSelected(next);
    setIsMenuOpen(false);
  };

  const handleCreate = async (name: string) => {
    const created = await createBoard(name);
    setBoards([...boards, created]);
    select(created.id);
  };

  const handleRename = async (id: number, name: string) => {
    const renamed = await renameBoard(id, name);
    setBoards(boards.map((board) => (board.id === id ? renamed : board)));
  };

  const handleDelete = async (id: number) => {
    const board = boards.find((b) => b.id === id);
    if (!window.confirm(`Delete the board "${board?.name}" and all its cards?`)) {
      return;
    }
    await deleteBoard(id);
    const remaining = boards.filter((b) => b.id !== id);
    setBoards(remaining);
    if (id === selected) {
      select(remaining[0].id);
    }
  };

  const selectedBoard = boards.find((board) => board.id === selected);

  return (
    <div className="flex h-dvh overflow-hidden">
      <BoardsSidebar
        boards={boards}
        selected={selected}
        username={username}
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onSelect={select}
        onCreate={handleCreate}
        onRename={handleRename}
        onDelete={handleDelete}
        onOpenAccount={() => setIsAccountOpen(true)}
        onLogout={onLogout}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-[var(--stroke)] bg-white px-4 py-2 md:hidden">
          <button
            type="button"
            onClick={() => setIsMenuOpen(true)}
            aria-label="Open menu"
            className="rounded-md p-1.5 text-[var(--navy-dark)] transition hover:bg-[var(--surface)]"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-semibold text-[var(--navy-dark)]">
            Kanban Studio
          </span>
        </div>
        <div className="flex min-h-0 flex-1">
          {selectedBoard ? (
            <KanbanBoard
              key={selectedBoard.id}
              boardId={selectedBoard.id}
              name={selectedBoard.name}
            />
          ) : (
            <Overview onOpenBoard={select} />
          )}
        </div>
      </div>
      {isAccountOpen && (
        <AccountDialog
          username={username}
          onClose={() => setIsAccountOpen(false)}
          onDeleted={onAccountDeleted}
        />
      )}
    </div>
  );
};
