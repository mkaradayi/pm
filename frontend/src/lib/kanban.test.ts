import { formatDueDate, isOverdue, moveCard, parseLabels, today, type Column } from "@/lib/kanban";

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
