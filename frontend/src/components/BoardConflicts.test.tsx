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

const ifMatchOfSaves = (callsTo: ReturnType<typeof mockApi>["callsTo"]) =>
  callsTo(/^\/api\/boards\/1$/, "PUT").map(
    ([, init]) => (init?.headers as Record<string, string>)["If-Match"]
  );

const archiveCard = (title: string) =>
  userEvent.click(screen.getByRole("button", { name: `Archive ${title}` }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saving when the board changed elsewhere", () => {
  it("bases each save on the version the last response returned", async () => {
    const { callsTo } = await renderBoard();
    await archiveCard("Align roadmap themes");
    await waitFor(() => expect(ifMatchOfSaves(callsTo)).toHaveLength(1));
    await archiveCard("Gather customer signals");
    await waitFor(() => expect(ifMatchOfSaves(callsTo)).toEqual(['"1"', '"2"']));
  });

  it("reloads the board and explains when a save is rejected", async () => {
    const { changeElsewhere, boards } = await renderBoard();
    changeElsewhere(1, (data) => {
      data.columns[0].title = "Renamed in another tab";
    });

    await archiveCard("Align roadmap themes");

    const notice = await screen.findByRole("status", { name: "Board reloaded" });
    expect(notice).toHaveTextContent(/changed in another tab or by the ai/i);
    // The other tab's change is shown and kept; the rejected archive is not applied
    const backlog = screen.getByTestId("column-col-backlog");
    expect(within(backlog).getByLabelText("Column title")).toHaveValue("Renamed in another tab");
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(boards.get(1)!.data.columns[0].title).toBe("Renamed in another tab");
    expect(boards.get(1)!.data.cards["card-1"].archived).toBe(false);

    await userEvent.click(within(notice).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status", { name: "Board reloaded" })).not.toBeInTheDocument();
  });

  it("saves normally again after reloading", async () => {
    const { changeElsewhere, boards } = await renderBoard();
    changeElsewhere(1, (data) => {
      data.columns[0].title = "Elsewhere";
    });
    await archiveCard("Align roadmap themes");
    await screen.findByRole("status", { name: "Board reloaded" });

    await archiveCard("Gather customer signals");
    await waitFor(() => expect(boards.get(1)!.data.cards["card-2"].archived).toBe(true));
    expect(boards.get(1)!.data.columns[0].title).toBe("Elsewhere");
  });

  it("never overwrites the other change with queued stale saves", async () => {
    const { changeElsewhere, boards } = await renderBoard();
    changeElsewhere(1, (data) => {
      data.columns[1].title = "Kept";
    });
    const title = within(screen.getByTestId("column-col-backlog")).getByLabelText(
      "Column title"
    );
    // One save per keystroke; the first is based on the stale board
    await userEvent.type(title, "xyz");
    await screen.findByRole("status", { name: "Board reloaded" });
    // The rejected "x" is dropped; later keys were typed on the reloaded board
    await waitFor(() =>
      expect(boards.get(1)!.data.columns[0].title).toBe((title as HTMLInputElement).value)
    );
    expect(boards.get(1)!.data.columns[0].title).not.toContain("x");
    expect(boards.get(1)!.data.columns[1].title).toBe("Kept");
  });

  it("continues from the version a restore returns", async () => {
    const { callsTo } = await renderBoard();
    // Restore the created revision through the history, then save again
    await archiveCard("Align roadmap themes");
    await waitFor(() => expect(ifMatchOfSaves(callsTo)).toEqual(['"1"']));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: /history/i }));
    const dialog = screen.getByRole("dialog", { name: "History" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Restore" }));
    await screen.findByText("Align roadmap themes");

    await archiveCard("Gather customer signals");
    // version 2 after the archive, 3 after the restore
    await waitFor(() => expect(ifMatchOfSaves(callsTo)).toEqual(['"1"', '"3"']));
    expect(screen.queryByRole("status", { name: "Board reloaded" })).not.toBeInTheDocument();
  });
});
