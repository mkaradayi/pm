import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Overview } from "@/components/Overview";
import { today } from "@/lib/kanban";
import { mockApi } from "@/test/api";

const inDays = (days: number) => {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const renderOverview = async (setup?: (api: ReturnType<typeof mockApi>) => void) => {
  const api = mockApi({ extraBoards: ["Launch"] });
  setup?.(api);
  const onOpenBoard = vi.fn();
  render(<Overview onOpenBoard={onOpenBoard} />);
  await screen.findByRole("heading", { name: "Overview" });
  return { ...api, onOpenBoard };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Overview", () => {
  it("shows totals", async () => {
    await renderOverview();
    const stat = (label: string) => screen.getByText(label, { selector: "p" }).nextSibling;
    expect(stat("Boards")).toHaveTextContent("2");
    expect(stat("Cards")).toHaveTextContent("8");
    // The sample board's two due dates are in the past
    expect(stat("Overdue")).toHaveTextContent("2");
  });

  it("shows a tile per board with column counts and progress", async () => {
    await renderOverview();
    const tile = screen.getByRole("button", { name: "Open My Board" });
    expect(tile).toHaveTextContent("8 cards");
    expect(tile).toHaveTextContent("25% done"); // 2 of 8 in Done
    const columns = within(tile).getAllByRole("listitem").map((li) => li.textContent);
    expect(columns).toEqual(["Backlog2", "Discovery1", "In Progress2", "Review1", "Done2"]);
    expect(screen.getByRole("button", { name: "Open Launch" })).toHaveTextContent("0% done");
  });

  it("opens a board from its tile", async () => {
    const { onOpenBoard } = await renderOverview();
    await userEvent.click(screen.getByRole("button", { name: "Open Launch" }));
    expect(onOpenBoard).toHaveBeenCalledWith(2);
  });

  it("lists overdue cards and opens their board", async () => {
    const { onOpenBoard } = await renderOverview();
    const overdue = screen.getByRole("region", { name: "Overdue" });
    const items = within(overdue).getAllByRole("button");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("QA micro-interactions"),
      expect.stringContaining("Prototype analytics view"),
    ]);
    expect(items[0]).toHaveTextContent("My Board / Review");
    expect(items[0]).toHaveTextContent("high");
    await userEvent.click(items[1]);
    expect(onOpenBoard).toHaveBeenCalledWith(1);
  });

  it("lists cards due in the next 7 days", async () => {
    await renderOverview(({ boards }) => {
      const { data } = boards.get(2)!;
      data.cards.soon = { id: "soon", title: "Soon", details: "", priority: null, dueDate: inDays(3), labels: [] };
      data.cards.later = { id: "later", title: "Later", details: "", priority: null, dueDate: inDays(30), labels: [] };
      data.cards.done = { id: "done", title: "Finished", details: "", priority: null, dueDate: inDays(1), labels: [] };
      data.columns[0].cardIds.push("soon", "later");
      data.columns[4].cardIds.push("done");
    });
    const soon = screen.getByRole("region", { name: /due in the next 7 days/i });
    expect(within(soon).getAllByRole("button")).toHaveLength(1);
    expect(soon).toHaveTextContent("Launch / Backlog");
    expect(screen.queryByText("Later")).not.toBeInTheDocument();
    expect(screen.queryByText("Finished")).not.toBeInTheDocument();
  });

  it("shows empty states", async () => {
    await renderOverview(({ boards }) => {
      Object.values(boards.get(1)!.data.cards).forEach((card) => (card.dueDate = null));
    });
    expect(screen.getByText("Nothing is overdue.")).toBeInTheDocument();
    expect(screen.getByText("Nothing is due this week.")).toBeInTheDocument();
  });
});
