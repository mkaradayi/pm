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

const lastSaved = async (savedBoards: ReturnType<typeof mockApi>["savedBoards"]) => {
  await waitFor(() => expect(savedBoards().length).toBeGreaterThan(0));
  return savedBoards().at(-1)!;
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("KanbanBoard", () => {
  it("shows a loading state, then the board from the API", async () => {
    mockApi();
    render(<KanbanBoard boardId={1} name="My Board" />);
    expect(screen.getByText(/loading board/i)).toBeInTheDocument();
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "My Board" })).toBeInTheDocument();
  });

  it("saves to its own board", async () => {
    const { callsTo } = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: /archive align roadmap themes/i })
    );
    await waitFor(() => expect(callsTo(/^\/api\/boards\/1$/, "PUT")).toHaveLength(1));
  });

  it("does not save on load", async () => {
    const { savedBoards } = await renderBoard();
    expect(savedBoards()).toHaveLength(0);
  });

  it("renames a column and saves it", async () => {
    const { savedBoards } = await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
    expect((await lastSaved(savedBoards)).columns[0].title).toBe("New Name");
  });

  it("adds a card and saves it", async () => {
    const { savedBoards } = await renderBoard();
    const column = getFirstColumn();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();
    const saved = await lastSaved(savedBoards);
    const newId = saved.columns[0].cardIds.at(-1)!;
    expect(saved.cards[newId]).toMatchObject({ title: "New card", details: "Notes" });
  });

  it("archives a card and saves it", async () => {
    const { savedBoards } = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: /archive align roadmap themes/i })
    );

    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
    const saved = await lastSaved(savedBoards);
    // Archived cards stay on the board, hidden
    expect(saved.cards["card-1"].archived).toBe(true);
    expect(saved.columns[0].cardIds).toEqual(["card-1", "card-2"]);
    expect(screen.getByText("7 cards across 5 columns")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archived (1)" })).toBeInTheDocument();
  });

  it("edits a card in the dialog and saves it", async () => {
    const { savedBoards } = await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );

    const dialog = screen.getByRole("dialog", { name: "Edit card" });
    const titleInput = within(dialog).getByLabelText("Title");
    expect(titleInput).toHaveValue("Align roadmap themes");
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("high");
    expect(within(dialog).getByLabelText("Labels")).toHaveValue("strategy");

    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    const detailsInput = within(dialog).getByLabelText("Details");
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.selectOptions(within(dialog).getByLabelText("Priority"), "low");
    await userEvent.type(within(dialog).getByLabelText("Due date"), "2999-04-01");
    const labels = within(dialog).getByLabelText("Labels");
    await userEvent.clear(labels);
    await userEvent.type(labels, "ops, web, ops");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(within(card).getByText("Updated title")).toBeInTheDocument();
    expect(within(card).getByText("Updated details")).toBeInTheDocument();
    expect(within(card).getByText("low")).toBeInTheDocument();
    expect(within(card).getByText(/due apr 1, 2999/i)).toBeInTheDocument();
    expect(within(card).getByText("web")).toBeInTheDocument();
    expect((await lastSaved(savedBoards)).cards["card-1"]).toEqual({
      id: "card-1",
      title: "Updated title",
      details: "Updated details",
      priority: "low",
      dueDate: "2999-04-01",
      labels: ["ops", "web"],
      checklist: [],
      archived: false,
    });
  });

  it("clears priority, due date and labels", async () => {
    const { savedBoards } = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: /edit prototype analytics view/i })
    );
    const dialog = screen.getByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("Due date"));
    await userEvent.clear(within(dialog).getByLabelText("Labels"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect((await lastSaved(savedBoards)).cards["card-3"]).toMatchObject({
      priority: null,
      dueDate: null,
      labels: [],
      checklist: [],
      archived: false,
    });
  });

  it("cancels editing a card without saving", async () => {
    const { savedBoards } = await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );

    const titleInput = screen.getByLabelText("Title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Discarded");
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(within(card).getByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.queryByText("Discarded")).not.toBeInTheDocument();
    expect(savedBoards()).toHaveLength(0);
  });

  it("shows priority, due date and labels on cards", async () => {
    await renderBoard();
    const card1 = screen.getByTestId("card-card-1");
    expect(within(card1).getByText("high")).toBeInTheDocument();
    expect(within(card1).getByText("strategy")).toBeInTheDocument();
    // card-6 is due 2026-02-20 in Review: overdue
    expect(within(screen.getByTestId("card-card-6")).getByTitle("Overdue")).toBeInTheDocument();
    // card-8 has no metadata
    expect(screen.getByTestId("card-card-8").querySelectorAll("span")).toHaveLength(0);
  });

  it("adds cards without priority, due date or labels", async () => {
    const { savedBoards } = await renderBoard();
    const column = getFirstColumn();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "Bare");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));
    const saved = await lastSaved(savedBoards);
    const id = saved.columns[0].cardIds.at(-1)!;
    expect(saved.cards[id]).toEqual({
      id,
      title: "Bare",
      details: "",
      priority: null,
      dueDate: null,
      labels: [],
      checklist: [],
      archived: false,
    });
  });

  describe("filters", () => {
    const visibleCardIds = () =>
      screen.getAllByTestId(/^card-/).map((card) => card.dataset.testid);

    it("searches cards by text", async () => {
      await renderBoard();
      await userEvent.type(screen.getByLabelText("Search cards"), "layout");
      expect(visibleCardIds()).toEqual(["card-card-3", "card-card-5"]);
      expect(screen.getByText("2 of 8 cards match")).toBeInTheDocument();
      // Columns show matching / total counts and an empty state
      const progress = screen.getByTestId("column-col-progress");
      expect(within(progress).getByLabelText("Card count")).toHaveTextContent("1/2");
      expect(
        within(screen.getByTestId("column-col-done")).getByText(/no matching cards/i)
      ).toBeInTheDocument();
    });

    it("filters by priority and label", async () => {
      await renderBoard();
      await userEvent.selectOptions(screen.getByLabelText("Filter by priority"), "medium");
      expect(visibleCardIds()).toEqual(["card-card-2", "card-card-5"]);
      await userEvent.selectOptions(screen.getByLabelText("Filter by label"), "design");
      expect(visibleCardIds()).toEqual(["card-card-5"]);
    });

    it("offers the board's labels", async () => {
      await renderBoard();
      const options = within(screen.getByLabelText("Filter by label")).getAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Any label",
        "design",
        "research",
        "strategy",
      ]);
    });

    it("shows only overdue cards", async () => {
      await renderBoard();
      const toggle = screen.getByRole("button", { name: "Overdue" });
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-pressed", "true");
      // Both seeded due dates (2026-02-20, 2026-03-15) are in the past
      expect(visibleCardIds()).toEqual(["card-card-3", "card-card-6"]);
    });

    it("clears the filters", async () => {
      await renderBoard();
      expect(screen.queryByRole("button", { name: /clear filters/i })).not.toBeInTheDocument();
      await userEvent.type(screen.getByLabelText("Search cards"), "nothing matches this");
      expect(screen.queryAllByTestId(/^card-/)).toHaveLength(0);
      await userEvent.click(screen.getByRole("button", { name: /clear filters/i }));
      expect(screen.getAllByTestId(/^card-/)).toHaveLength(8);
      expect(screen.getByLabelText("Search cards")).toHaveValue("");
      expect(screen.getByText("8 cards across 5 columns")).toBeInTheDocument();
    });

    it("keeps hidden cards when a visible card is edited", async () => {
      const { savedBoards } = await renderBoard();
      await userEvent.type(screen.getByLabelText("Search cards"), "roadmap");
      await userEvent.click(
        screen.getByRole("button", { name: "Archive Align roadmap themes" })
      );
      const saved = await lastSaved(savedBoards);
      expect(Object.keys(saved.cards)).toHaveLength(8);
      expect(saved.cards["card-1"].archived).toBe(true);
      expect(saved.cards["card-2"].archived).toBe(false);
    });
  });
});
