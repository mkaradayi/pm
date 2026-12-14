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

const openHistory = async () => {
  await userEvent.click(screen.getByRole("button", { name: /history/i }));
  const dialog = screen.getByRole("dialog", { name: "History" });
  await within(dialog).findAllByRole("listitem");
  return dialog;
};

const deleteFirstCard = async (savedBoards: () => unknown[]) => {
  await userEvent.click(screen.getByRole("button", { name: "Archive Align roadmap themes" }));
  await waitFor(() => expect(savedBoards()).toHaveLength(1));
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("HistoryDialog", () => {
  it("lists revisions newest first; the newest is current", async () => {
    const { savedBoards } = await renderBoard();
    await deleteFirstCard(savedBoards);
    const dialog = await openHistory();

    const items = within(dialog).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Edited");
    expect(items[0]).toHaveTextContent("7 cards");
    expect(items[0]).toHaveTextContent("Current");
    expect(items[1]).toHaveTextContent("Board created");
    expect(items[1]).toHaveTextContent("8 cards");
    expect(within(items[0]).queryByRole("button")).not.toBeInTheDocument();
  });

  it("restores a revision after confirmation", async () => {
    const { savedBoards, fetchMock } = await renderBoard();
    await deleteFirstCard(savedBoards);
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const dialog = await openHistory();
    await userEvent.click(within(dialog).getByRole("button", { name: "Restore" }));

    expect(confirm).toHaveBeenCalled();
    expect(await screen.findByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/boards/1/revisions/1/restore",
      expect.objectContaining({ method: "POST" })
    );
    // Restoring is saved by the backend, not by another PUT
    expect(savedBoards()).toHaveLength(1);
  });

  it("does not restore when not confirmed", async () => {
    const { savedBoards, callsTo } = await renderBoard();
    await deleteFirstCard(savedBoards);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const dialog = await openHistory();
    await userEvent.click(within(dialog).getByRole("button", { name: "Restore" }));
    expect(callsTo(/restore$/)).toHaveLength(0);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes with Close and Escape", async () => {
    await renderBoard();
    await openHistory();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await openHistory();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
