export type Priority = "low" | "medium" | "high";

export type ChecklistItem = { id: string; text: string; done: boolean };

export type Card = {
  id: string;
  title: string;
  details: string;
  priority: Priority | null;
  dueDate: string | null; // YYYY-MM-DD
  labels: string[];
  checklist: ChecklistItem[];
  // Archived cards stay in their column but are hidden
  archived: boolean;
};

export const PRIORITIES: Priority[] = ["high", "medium", "low"];

// The last column; its cards are finished, so they are never overdue
export const DONE_COLUMN_ID = "col-done";

export const newCard = (id: string, title: string, details: string): Card => ({
  id,
  title,
  details,
  priority: null,
  dueDate: null,
  labels: [],
  checklist: [],
  archived: false,
});

// Today's local date as YYYY-MM-DD
export const today = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

export const isOverdue = (dueDate: string | null, todayDate = today()) =>
  dueDate !== null && dueDate < todayDate;

// Due today or within the next `days` days (not overdue)
export const isDueSoon = (dueDate: string, todayDate = today(), days = 7) => {
  const limit = new Date(`${todayDate}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + days);
  return dueDate >= todayDate && dueDate <= limit.toISOString().slice(0, 10);
};

// "Mar 15", with the year when it is not the current one
export const formatDueDate = (dueDate: string, todayDate = today()) => {
  const date = new Date(`${dueDate}T00:00:00Z`);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: dueDate.slice(0, 4) === todayDate.slice(0, 4) ? undefined : "numeric",
    timeZone: "UTC",
  });
};

// "a, b ,a,," -> ["a", "b"]; at most 10 labels of 30 characters (the backend limits)
export const parseLabels = (text: string) =>
  [
    ...new Set(
      text
        .split(",")
        .map((label) => label.trim().slice(0, 30))
        .filter(Boolean)
    ),
  ].slice(0, 10);

export type Column = {
  id: string;
  title: string;
  cardIds: string[];
};

export type BoardData = {
  columns: Column[];
  cards: Record<string, Card>;
};

const isColumnId = (columns: Column[], id: string) =>
  columns.some((column) => column.id === id);

const findColumnId = (columns: Column[], id: string) => {
  if (isColumnId(columns, id)) {
    return id;
  }
  return columns.find((column) => column.cardIds.includes(id))?.id;
};

export const moveCard = (
  columns: Column[],
  activeId: string,
  overId: string
): Column[] => {
  const activeColumnId = findColumnId(columns, activeId);
  const overColumnId = findColumnId(columns, overId);

  if (!activeColumnId || !overColumnId) {
    return columns;
  }

  const activeColumn = columns.find((column) => column.id === activeColumnId);
  const overColumn = columns.find((column) => column.id === overColumnId);

  if (!activeColumn || !overColumn) {
    return columns;
  }

  const isOverColumn = isColumnId(columns, overId);

  if (activeColumnId === overColumnId) {
    if (isOverColumn) {
      const nextCardIds = activeColumn.cardIds.filter(
        (cardId) => cardId !== activeId
      );
      nextCardIds.push(activeId);
      return columns.map((column) =>
        column.id === activeColumnId
          ? { ...column, cardIds: nextCardIds }
          : column
      );
    }

    const oldIndex = activeColumn.cardIds.indexOf(activeId);
    const newIndex = activeColumn.cardIds.indexOf(overId);

    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
      return columns;
    }

    const nextCardIds = [...activeColumn.cardIds];
    nextCardIds.splice(oldIndex, 1);
    nextCardIds.splice(newIndex, 0, activeId);

    return columns.map((column) =>
      column.id === activeColumnId
        ? { ...column, cardIds: nextCardIds }
        : column
    );
  }

  const activeIndex = activeColumn.cardIds.indexOf(activeId);
  if (activeIndex === -1) {
    return columns;
  }

  const nextActiveCardIds = [...activeColumn.cardIds];
  nextActiveCardIds.splice(activeIndex, 1);

  const nextOverCardIds = [...overColumn.cardIds];
  if (isOverColumn) {
    nextOverCardIds.push(activeId);
  } else {
    const overIndex = overColumn.cardIds.indexOf(overId);
    const insertIndex = overIndex === -1 ? nextOverCardIds.length : overIndex;
    nextOverCardIds.splice(insertIndex, 0, activeId);
  }

  return columns.map((column) => {
    if (column.id === activeColumnId) {
      return { ...column, cardIds: nextActiveCardIds };
    }
    if (column.id === overColumnId) {
      return { ...column, cardIds: nextOverCardIds };
    }
    return column;
  });
};

export const createId = (prefix: string) => {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}-${randomPart}${timePart}`;
};

export type CardFilter = {
  text: string;
  priority: Priority | "";
  label: string;
  overdueOnly: boolean;
};

export const EMPTY_FILTER: CardFilter = {
  text: "",
  priority: "",
  label: "",
  overdueOnly: false,
};

export const isFilterActive = (filter: CardFilter) =>
  filter.text.trim() !== "" ||
  filter.priority !== "" ||
  filter.label !== "" ||
  filter.overdueOnly;

// Text matches the title, details or a label, ignoring case
export const matchesFilter = (
  card: Card,
  filter: CardFilter,
  isDone: boolean,
  todayDate = today()
) => {
  const text = filter.text.trim().toLowerCase();
  if (
    text &&
    ![card.title, card.details, ...card.labels].some((value) =>
      value.toLowerCase().includes(text)
    )
  ) {
    return false;
  }
  if (filter.priority && card.priority !== filter.priority) {
    return false;
  }
  if (filter.label && !card.labels.includes(filter.label)) {
    return false;
  }
  return !filter.overdueOnly || (!isDone && isOverdue(card.dueDate, todayDate));
};

// Every label used on the board's active cards, sorted
export const boardLabels = (board: BoardData) =>
  [
    ...new Set(
      Object.values(board.cards)
        .filter((card) => !card.archived)
        .flatMap((card) => card.labels)
    ),
  ].sort();

export const activeCardCount = (board: BoardData) =>
  Object.values(board.cards).filter((card) => !card.archived).length;

// "1 card", "2 cards"
export const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;
