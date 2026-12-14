import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Workspace } from "@/components/Workspace";
import { mockApi } from "@/test/api";

const renderWorkspace = async (options?: Parameters<typeof mockApi>[0]) => {
  const api = mockApi(options);
  render(<Workspace username="user" onLogout={() => {}} onAccountDeleted={() => {}} />);
  await screen.findAllByTestId(/column-/i);
  return api;
};

const nav = () => screen.getByRole("navigation", { name: "Boards" });
const heading = (name: string) => screen.findByRole("heading", { name });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("Workspace", () => {
  it("lists the boards and opens the first one", async () => {
    await renderWorkspace({ extraBoards: ["Launch"] });
    const items = within(nav()).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["My Board", "Launch"]);
    expect(await heading("My Board")).toBeInTheDocument();
    expect(within(nav()).getByRole("button", { name: "My Board" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("switches boards and remembers the choice", async () => {
    await renderWorkspace({ extraBoards: ["Launch"] });
    await userEvent.click(within(nav()).getByRole("button", { name: "Launch" }));
    expect(await heading("Launch")).toBeInTheDocument();
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
    expect(localStorage.getItem("pm-selected-board")).toBe("2");
  });

  it("opens the remembered board", async () => {
    localStorage.setItem("pm-selected-board", "2");
    await renderWorkspace({ extraBoards: ["Launch"] });
    expect(await heading("Launch")).toBeInTheDocument();
  });

  it("falls back to the first board when the remembered one is gone", async () => {
    localStorage.setItem("pm-selected-board", "99");
    await renderWorkspace();
    expect(await heading("My Board")).toBeInTheDocument();
  });

  it("creates a board and opens it", async () => {
    const { fetchMock } = await renderWorkspace();
    await userEvent.click(screen.getByRole("button", { name: "New board" }));
    await userEvent.type(screen.getByLabelText("New board name"), "  Roadmap {Enter}");

    expect(await heading("Roadmap")).toBeInTheDocument();
    expect(within(nav()).getByRole("button", { name: "Roadmap" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/boards",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Roadmap" }) })
    );
    // New boards start empty
    expect(screen.getAllByText(/drop a card here/i)).toHaveLength(5);
  });

  it("cancels creating a board with Escape", async () => {
    const { callsTo } = await renderWorkspace();
    await userEvent.click(screen.getByRole("button", { name: "New board" }));
    await userEvent.type(screen.getByLabelText("New board name"), "Nope{Escape}");
    expect(screen.queryByLabelText("New board name")).not.toBeInTheDocument();
    expect(callsTo(/^\/api\/boards$/, "POST")).toHaveLength(0);
  });

  it("renames a board", async () => {
    await renderWorkspace();
    await userEvent.click(screen.getByRole("button", { name: "Rename My Board" }));
    const input = screen.getByLabelText("Board name");
    await userEvent.clear(input);
    await userEvent.type(input, "Product{Enter}");

    expect(await heading("Product")).toBeInTheDocument();
    expect(within(nav()).getByRole("button", { name: "Product" })).toBeInTheDocument();
  });

  it("deletes a board after confirmation and opens another", async () => {
    await renderWorkspace({ extraBoards: ["Launch"] });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "Delete My Board" }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("My Board"));
    expect(await heading("Launch")).toBeInTheDocument();
    expect(within(nav()).queryByRole("button", { name: "My Board" })).not.toBeInTheDocument();
  });

  it("keeps the board when deletion is not confirmed", async () => {
    const { callsTo } = await renderWorkspace({ extraBoards: ["Launch"] });
    vi.spyOn(window, "confirm").mockReturnValue(false);
    await userEvent.click(screen.getByRole("button", { name: "Delete Launch" }));
    expect(within(nav()).getByRole("button", { name: "Launch" })).toBeInTheDocument();
    expect(callsTo(/^\/api\/boards\/2$/, "DELETE")).toHaveLength(0);
  });

  it("cannot delete the only board", async () => {
    await renderWorkspace();
    expect(screen.queryByRole("button", { name: "Delete My Board" })).not.toBeInTheDocument();
  });

  it("keeps a separate chat per board", async () => {
    const { chatRequests } = await renderWorkspace({ extraBoards: ["Launch"] });
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    await userEvent.type(screen.getByLabelText("Message"), "Hi{Enter}");
    await screen.findByText("Hello from the AI");

    await userEvent.click(within(nav()).getByRole("button", { name: "Launch" }));
    await heading("Launch");
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    expect(screen.queryByText("Hello from the AI")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Message"), "Hey{Enter}");
    await waitFor(() => expect(chatRequests()).toHaveLength(2));
    expect(chatRequests().map((r) => r.url)).toEqual([
      "/api/boards/1/chat",
      "/api/boards/2/chat",
    ]);
  });

  it("opens and closes the menu on small screens", async () => {
    await renderWorkspace();
    expect(nav()).toHaveClass("hidden");
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(nav()).not.toHaveClass("hidden");
    await userEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(nav()).toHaveClass("hidden");
  });

  it("opens the overview, remembers it and opens a board from it", async () => {
    await renderWorkspace({ extraBoards: ["Launch"] });
    await userEvent.click(within(nav()).getByRole("button", { name: "Overview" }));
    expect(await heading("Overview")).toBeInTheDocument();
    expect(within(nav()).getByRole("button", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(localStorage.getItem("pm-selected-board")).toBe("overview");

    await userEvent.click(screen.getByRole("button", { name: "Open Launch" }));
    expect(await heading("Launch")).toBeInTheDocument();
    expect(localStorage.getItem("pm-selected-board")).toBe("2");
  });

  it("starts on the overview when it was open last", async () => {
    localStorage.setItem("pm-selected-board", "overview");
    mockApi();
    render(<Workspace username="user" onLogout={() => {}} onAccountDeleted={() => {}} />);
    expect(await heading("Overview")).toBeInTheDocument();
  });
});
