"use client";

import { useEffect, useState } from "react";
import { AccountDialog } from "@/components/AccountDialog";
import { BoardsSidebar } from "@/components/BoardsSidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { MenuIcon } from "@/components/icons";
import {
  createBoard,
  deleteBoard,
  listBoards,
  renameBoard,
  type BoardSummary,
} from "@/lib/api";

// Remembers the last opened board in this browser
const SELECTED_KEY = "pm-selected-board";

type WorkspaceProps = {
  username: string;
  onLogout: () => void;
  onAccountDeleted: () => void;
};

export const Workspace = ({ username, onLogout, onAccountDeleted }: WorkspaceProps) => {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  useEffect(() => {
    listBoards().then((loaded) => {
      const remembered = Number(localStorage.getItem(SELECTED_KEY));
      setBoards(loaded);
      setSelectedId(
        loaded.some((board) => board.id === remembered) ? remembered : loaded[0].id
      );
    });
  }, []);

  if (!boards || selectedId === null) {
    return (
      <p className="p-12 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
        Loading boards...
      </p>
    );
  }

  const select = (id: number) => {
    localStorage.setItem(SELECTED_KEY, String(id));
    setSelectedId(id);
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
    if (id === selectedId) {
      select(remaining[0].id);
    }
  };

  const selected = boards.find((board) => board.id === selectedId)!;

  return (
    <div className="flex h-dvh overflow-hidden">
      <BoardsSidebar
        boards={boards}
        selectedId={selectedId}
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
          <KanbanBoard key={selected.id} boardId={selected.id} name={selected.name} />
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
