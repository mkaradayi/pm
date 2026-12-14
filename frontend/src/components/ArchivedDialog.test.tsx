import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { mockApi } from "@/test/api";

const renderBoard = async () => {
  const api = mockApi();
  render(<KanbanBoard boardId={1} name="My Board" />);
  await screen.findAllByTestId(/column-/i);
  return api;
};

const archive = (title: string) =>
  userEvent.click(screen.getByRole("button", { name: `Archive ${title}` }));

const openArchive = async () => {
  await userEvent.click(screen.getByRole("button", { name: /^archived/i }));
  return screen.getByRole("dialog", { name: "Archived cards" });
};

const lastSaved = async (savedBoards: ReturnType<typeof mockApi>["savedBoards"]) => {
  await waitFor(() => expect(savedBoards().length).toBeGreaterThan(0));
  return savedBoards().at(-1)!;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("archived cards", () => {
  it("shows an empty archive", async () => {
    await renderBoard();
    expect(screen.getByRole("button", { name: "Archived (0)" })).toBeInTheDocument();
    expect(await openArchive()).toHaveTextContent("No archived cards.");
  });

  it("lists archived cards with their column", async () => {
    await renderBoard();
    await archive("QA micro-interactions");
    await archive("Align roadmap themes");
    const items = within(await openArchive()).getAllByRole("listitem");
    // Board order, not archive order
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Align roadmap themesBacklog"),
      expect.stringContaining("QA micro-interactionsReview"),
    ]);
  });

  it("restores a card to its place in the column", async () => {
    const { savedBoards } = await renderBoard();
    await archive("Align roadmap themes");
    const dialog = await openArchive();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Restore Align roadmap themes" })
    );

    expect(dialog).toHaveTextContent("No archived cards.");
    const backlog = screen.getByTestId("column-col-backlog");
    expect(
      within(backlog)
        .getAllByTestId(/^card-/)
        .map((card) => card.dataset.testid)
    ).toEqual(["card-card-1", "card-card-2"]);
    expect((await lastSaved(savedBoards)).cards["card-1"].archived).toBe(false);
  });

  it("deletes a card permanently after confirmation", async () => {
    const { savedBoards } = await renderBoard();
    await archive("Align roadmap themes");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const dialog = await openArchive();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete Align roadmap themes permanently" })
    );

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Align roadmap themes"));
    await waitFor(async () => {
      const saved = await lastSaved(savedBoards);
      expect(saved.cards["card-1"]).toBeUndefined();
      expect(saved.columns[0].cardIds).toEqual(["card-2"]);
    });
    expect(screen.getByRole("button", { name: "Archived (0)" })).toBeInTheDocument();
  });

  it("keeps the card when deletion is not confirmed", async () => {
    await renderBoard();
    await archive("Align roadmap themes");
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const dialog = await openArchive();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete Align roadmap themes permanently" })
    );
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(1);
  });

  it("leaves archived cards out of filters, labels and counts", async () => {
    await renderBoard();
    await archive("Align roadmap themes"); // the only "strategy" card
    await userEvent.type(screen.getByLabelText("Search cards"), "roadmap");
    expect(screen.queryAllByTestId(/^card-/)).toHaveLength(0);
    expect(screen.getByText("0 of 7 cards match")).toBeInTheDocument();
    const labels = within(screen.getByLabelText("Filter by label")).getAllByRole("option");
    expect(labels.map((option) => option.textContent)).not.toContain("strategy");
  });

  it("closes with Close and Escape", async () => {
    await renderBoard();
    await openArchive();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await openArchive();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
