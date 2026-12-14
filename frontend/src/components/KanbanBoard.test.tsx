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
      screen.getByRole("button", { name: /delete align roadmap themes/i })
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

  it("deletes a card and saves it", async () => {
    const { savedBoards } = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: /delete align roadmap themes/i })
    );

    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
    const saved = await lastSaved(savedBoards);
    expect(saved.cards["card-1"]).toBeUndefined();
    expect(saved.columns[0].cardIds).toEqual(["card-2"]);
  });

  it("edits a card and saves it", async () => {
    const { savedBoards } = await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );

    const titleInput = within(card).getByLabelText("Card title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    const detailsInput = within(card).getByLabelText("Card details");
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.click(within(card).getByRole("button", { name: /save/i }));

    expect(within(card).getByText("Updated title")).toBeInTheDocument();
    expect(within(card).getByText("Updated details")).toBeInTheDocument();
    expect((await lastSaved(savedBoards)).cards["card-1"]).toEqual({
      id: "card-1",
      title: "Updated title",
      details: "Updated details",
    });
  });

  it("cancels editing a card without saving", async () => {
    const { savedBoards } = await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );

    const titleInput = within(card).getByLabelText("Card title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Discarded");
    await userEvent.click(within(card).getByRole("button", { name: /cancel/i }));

    expect(within(card).getByText("Align roadmap themes")).toBeInTheDocument();
    expect(within(card).queryByText("Discarded")).not.toBeInTheDocument();
    expect(savedBoards()).toHaveLength(0);
  });
});
