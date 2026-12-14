import {
  boardLabels,
  EMPTY_FILTER,
  formatDueDate,
  isDueSoon,
  isFilterActive,
  matchesFilter,
  newCard,
  type Card,
  type CardFilter,
 
  isOverdue,
  moveCard,
  parseLabels,
  plural,
  today,
  type Column,
} from "@/lib/kanban";
import { sampleBoard } from "@/test/board";

describe("moveCard", () => {
  const baseColumns: Column[] = [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ];

  it("reorders cards in the same column", () => {
    const result = moveCard(baseColumns, "card-2", "card-1");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("moves cards to another column", () => {
    const result = moveCard(baseColumns, "card-2", "card-3");
    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2", "card-3"]);
  });

  it("drops cards to the end of a column", () => {
    const result = moveCard(baseColumns, "card-1", "col-b");
    expect(result[0].cardIds).toEqual(["card-2"]);
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });

  it("moves a card to the end of its own column", () => {
    const result = moveCard(baseColumns, "card-1", "col-a");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("returns columns unchanged for unknown ids", () => {
    expect(moveCard(baseColumns, "missing", "card-1")).toBe(baseColumns);
    expect(moveCard(baseColumns, "card-1", "missing")).toBe(baseColumns);
  });
});

describe("card fields", () => {
  it("detects overdue dates", () => {
    expect(isOverdue("2026-05-01", "2026-05-02")).toBe(true);
    expect(isOverdue("2026-05-02", "2026-05-02")).toBe(false);
    expect(isOverdue("2026-05-03", "2026-05-02")).toBe(false);
    expect(isOverdue(null, "2026-05-02")).toBe(false);
  });

  it("formats due dates, with the year only when it differs", () => {
    expect(formatDueDate("2026-03-05", "2026-12-14")).toBe("Mar 5");
    expect(formatDueDate("2027-01-31", "2026-12-14")).toBe("Jan 31, 2027");
  });

  it("detects cards due within a week", () => {
    expect(isDueSoon("2026-12-14", "2026-12-14")).toBe(true);
    expect(isDueSoon("2026-12-21", "2026-12-14")).toBe(true);
    expect(isDueSoon("2026-12-22", "2026-12-14")).toBe(false);
    expect(isDueSoon("2026-12-13", "2026-12-14")).toBe(false);
    // Across a month and year end
    expect(isDueSoon("2027-01-02", "2026-12-28")).toBe(true);
    expect(isDueSoon("2026-12-31", "2026-12-28", 2)).toBe(false);
  });

  it("pluralizes counts", () => {
    expect(plural(0, "card")).toBe("0 cards");
    expect(plural(1, "card")).toBe("1 card");
    expect(plural(2, "card")).toBe("2 cards");
  });

  it("returns today as YYYY-MM-DD", () => {
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("parses labels", () => {
    expect(parseLabels(" a, b ,a,, ")).toEqual(["a", "b"]);
    expect(parseLabels("")).toEqual([]);
    expect(parseLabels("x".repeat(40))).toEqual(["x".repeat(30)]);
    expect(parseLabels(Array.from({ length: 12 }, (_, i) => `l${i}`).join(","))).toHaveLength(10);
  });
});

describe("filters", () => {
  const card: Card = {
    ...newCard("c", "Launch Website", "Ship the new landing page"),
    priority: "high",
    dueDate: "2026-05-01",
    labels: ["web", "marketing"],
  };
  const filter = (changes: Partial<CardFilter>) => ({ ...EMPTY_FILTER, ...changes });
  const matches = (changes: Partial<CardFilter>, isDone = false) =>
    matchesFilter(card, filter(changes), isDone, "2026-06-01");

  it("matches everything with the empty filter", () => {
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(matches({})).toBe(true);
  });

  it("knows when a filter is active", () => {
    expect(isFilterActive(filter({ text: "  " }))).toBe(false);
    expect(isFilterActive(filter({ text: "x" }))).toBe(true);
    expect(isFilterActive(filter({ priority: "low" }))).toBe(true);
    expect(isFilterActive(filter({ label: "web" }))).toBe(true);
    expect(isFilterActive(filter({ overdueOnly: true }))).toBe(true);
  });

  it("matches text in the title, details or labels, ignoring case", () => {
    expect(matches({ text: "website" })).toBe(true);
    expect(matches({ text: " LANDING " })).toBe(true);
    expect(matches({ text: "market" })).toBe(true);
    expect(matches({ text: "budget" })).toBe(false);
  });

  it("matches priority and label exactly", () => {
    expect(matches({ priority: "high" })).toBe(true);
    expect(matches({ priority: "low" })).toBe(false);
    expect(matches({ label: "web" })).toBe(true);
    expect(matches({ label: "we" })).toBe(false);
  });

  it("matches overdue cards outside the Done column", () => {
    expect(matches({ overdueOnly: true })).toBe(true);
    expect(matches({ overdueOnly: true }, true)).toBe(false);
    expect(
      matchesFilter({ ...card, dueDate: null }, filter({ overdueOnly: true }), false)
    ).toBe(false);
  });

  it("combines all conditions", () => {
    expect(matches({ text: "launch", priority: "high", label: "web", overdueOnly: true })).toBe(
      true
    );
    expect(matches({ text: "launch", priority: "medium" })).toBe(false);
  });

  it("lists the board's labels, sorted and unique", () => {
    expect(boardLabels(sampleBoard)).toEqual(["design", "research", "strategy"]);
  });
});
