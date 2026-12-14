"use client";

import { useEffect, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ArchivedDialog } from "@/components/ArchivedDialog";
import { CardDialog } from "@/components/CardDialog";
import { ChatSidebar } from "@/components/ChatSidebar";
import { HistoryDialog } from "@/components/HistoryDialog";
import { FilterBar } from "@/components/FilterBar";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { ArchiveIcon, CloseIcon, HistoryIcon, SparklesIcon } from "@/components/icons";
import { BoardChangedError, getBoard, restoreRevision, saveBoard } from "@/lib/api";
import {
  activeCardCount,
  boardLabels,
  createId,
  DONE_COLUMN_ID,
  EMPTY_FILTER,
  isFilterActive,
  matchesFilter,
  moveCard,
  newCard,
  plural,
  type BoardData,
  type Card,
} from "@/lib/kanban";

type KanbanBoardProps = {
  boardId: number;
  name: string;
};

// Render with key={boardId} so switching boards resets the state and chat
export const KanbanBoard = ({ boardId, name }: KanbanBoardProps) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  // The revision that undoes the AI's last change, until the board is edited by hand
  const [undoRevisionId, setUndoRevisionId] = useState<number | null>(null);
  // Shown after a save was rejected because the board changed elsewhere
  const [isReloaded, setIsReloaded] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  useEffect(() => {
    getBoard(boardId).then(setBoard);
  }, [boardId]);

  if (!board) {
    return (
      <p className="p-12 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
        Loading board...
      </p>
    );
  }

  const update = (next: BoardData) => {
    setBoard(next);
    setUndoRevisionId(null);
    saveBoard(boardId, next).catch(async (error) => {
      if (!(error instanceof BoardChangedError)) {
        throw error;
      }
      setBoard(await getBoard(boardId));
      setIsReloaded(true);
    });
  };

  // The backend already saved boards changed by the AI or restored
  const handleAIChange = (next: BoardData, undoId: number | null) => {
    setBoard(next);
    setUndoRevisionId(undoId);
  };

  const handleUndo = async () => {
    if (undoRevisionId === null) {
      return;
    }
    setUndoRevisionId(null);
    setBoard(await restoreRevision(boardId, undoRevisionId));
  };

  const handleRestored = (restored: BoardData) => {
    setIsHistoryOpen(false);
    setUndoRevisionId(null);
    setBoard(restored);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    update({
      ...board,
      columns: moveCard(board.columns, active.id as string, over.id as string),
    });
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    update({
      ...board,
      columns: board.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    });
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const id = createId("card");
    update({
      cards: {
        ...board.cards,
        [id]: newCard(id, title, details),
      },
      columns: board.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, id] }
          : column
      ),
    });
  };

  const handleSaveCard = (card: Card) => {
    setOpenCardId(null);
    update({ ...board, cards: { ...board.cards, [card.id]: card } });
  };

  const setArchived = (cardId: string, archived: boolean) => {
    update({
      ...board,
      cards: { ...board.cards, [cardId]: { ...board.cards[cardId], archived } },
    });
  };

  // Permanent; only offered for archived cards
  const handleDeleteCard = (cardId: string) => {
    update({
      cards: Object.fromEntries(
        Object.entries(board.cards).filter(([id]) => id !== cardId)
      ),
      columns: board.columns.map((column) => ({
        ...column,
        cardIds: column.cardIds.filter((id) => id !== cardId),
      })),
    });
  };

  const activeCard = activeCardId ? board.cards[activeCardId] : null;
  // The AI may delete the card while its dialog is open
  const openCard = openCardId ? board.cards[openCardId] : undefined;
  const cardCount = activeCardCount(board);
  const archivedCount = Object.keys(board.cards).length - cardCount;
  const isFiltered = isFilterActive(filter);
  const activeCards = Object.fromEntries(
    board.columns.map((column) => [
      column.id,
      column.cardIds.map((cardId) => board.cards[cardId]).filter((card) => !card.archived),
    ])
  );
  const visibleCards = Object.fromEntries(
    board.columns.map((column) => [
      column.id,
      activeCards[column.id].filter((card) =>
        matchesFilter(card, filter, column.id === DONE_COLUMN_ID)
      ),
    ])
  );
  const visibleCount = Object.values(visibleCards).flat().length;

  return (
    <div className="flex h-full min-w-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--stroke)] bg-white/80 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-4">
            <span className="h-9 w-1.5 rounded-full bg-[var(--accent-yellow)]" />
            <div>
              <h1 className="font-display text-2xl font-semibold leading-tight text-[var(--navy-dark)]">
                {name}
              </h1>
              <p className="text-xs text-[var(--gray-text)]">
                {isFiltered
                  ? `${visibleCount} of ${cardCount} cards match`
                  : `${plural(cardCount, "card")} across ${board.columns.length} columns`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterBar filter={filter} labels={boardLabels(board)} onChange={setFilter} />
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="flex items-center gap-2 rounded-full border border-[var(--stroke-strong)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
            >
              <HistoryIcon className="h-4 w-4" />
              History
            </button>
            <button
              type="button"
              onClick={() => setIsArchiveOpen(true)}
              className="flex items-center gap-2 rounded-full border border-[var(--stroke-strong)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
            >
              <ArchiveIcon className="h-4 w-4" />
              Archived ({archivedCount})
            </button>
            {!isChatOpen && (
              <button
                type="button"
                onClick={() => setIsChatOpen(true)}
                className="flex items-center gap-2 rounded-full bg-[var(--primary-blue)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
              >
                <SparklesIcon className="h-4 w-4" />
                AI Assistant
              </button>
            )}
          </div>
        </header>

        {isReloaded && (
          <div
            role="status"
            aria-label="Board reloaded"
            className="flex items-center justify-between gap-3 border-b border-[var(--accent-yellow)] bg-[rgba(236,173,10,0.12)] px-6 py-2 text-sm text-[var(--navy-dark)]"
          >
            This board was changed in another tab or by the AI, so your last change was not
            saved. Showing the latest version.
            <button
              type="button"
              onClick={() => setIsReloaded(false)}
              aria-label="Dismiss"
              className="rounded-full p-1 text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section className="flex min-h-0 flex-1 gap-4 overflow-x-auto p-6">
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={visibleCards[column.id]}
                totalCount={activeCards[column.id].length}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onArchiveCard={(cardId) => setArchived(cardId, true)}
                onOpenCard={setOpenCardId}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[280px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {openCard && (
        <CardDialog
          card={openCard}
          onSave={handleSaveCard}
          onClose={() => setOpenCardId(null)}
        />
      )}

      {isArchiveOpen && (
        <ArchivedDialog
          board={board}
          onRestore={(cardId) => setArchived(cardId, false)}
          onDelete={handleDeleteCard}
          onClose={() => setIsArchiveOpen(false)}
        />
      )}

      {isHistoryOpen && (
        <HistoryDialog
          boardId={boardId}
          onRestored={handleRestored}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}

      <ChatSidebar
        boardId={boardId}
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        onBoardChange={handleAIChange}
        canUndo={undoRevisionId !== null}
        onUndo={handleUndo}
      />
    </div>
  );
};
