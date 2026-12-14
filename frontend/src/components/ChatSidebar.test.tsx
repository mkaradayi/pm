import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { mockApi } from "@/test/api";
import { sampleBoard } from "@/test/board";

const renderBoard = async (options?: Parameters<typeof mockApi>[0]) => {
  const api = mockApi(options);
  render(<KanbanBoard boardId={1} name="My Board" />);
  await screen.findAllByTestId(/column-/i);
  return api;
};

const send = async (message: string) => {
  await userEvent.type(screen.getByLabelText("Message"), message);
  await userEvent.click(screen.getByRole("button", { name: /send/i }));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ChatSidebar", () => {
  it("opens and closes", async () => {
    await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    expect(screen.getByRole("complementary", { name: /ai chat/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("complementary", { name: /ai chat/i })).not.toBeInTheDocument();
  });

  it("shows the user message and the reply, and sends the history", async () => {
    const { chatRequests } = await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    await send("Hi there");

    const chat = screen.getByRole("complementary", { name: /ai chat/i });
    expect(within(chat).getByText("Hi there")).toBeInTheDocument();
    expect(await within(chat).findByText("Hello from the AI")).toBeInTheDocument();

    await send("Second");
    await within(chat).findByText("Second");
    expect(chatRequests()).toEqual([
      { url: "/api/boards/1/chat", message: "Hi there", history: [] },
      {
        url: "/api/boards/1/chat",
        message: "Second",
        history: [
          { role: "user", content: "Hi there" },
          { role: "assistant", content: "Hello from the AI" },
        ],
      },
    ]);
  });

  it("renders markdown in AI replies", async () => {
    await renderBoard({
      chatResponse: { reply: "**Done**\n\n- first\n- second", board: null, undoRevisionId: null },
    });
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    await send("Hi");

    const chat = screen.getByRole("complementary", { name: /ai chat/i });
    expect((await within(chat).findByText("Done")).tagName).toBe("STRONG");
    expect(within(chat).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "first",
      "second",
    ]);
  });

  it("updates the board when the reply includes one", async () => {
    const board = structuredClone(sampleBoard);
    board.cards["card-1"].title = "Changed by AI";
    const { savedBoards } = await renderBoard({
      chatResponse: { reply: "Done", board, undoRevisionId: null },
    });
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    await send("Rename the first card");

    expect(await screen.findByText("Changed by AI")).toBeInTheDocument();
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
    expect(savedBoards()).toHaveLength(0);
  });

  it("shows an error when the request fails", async () => {
    await renderBoard({ chatStatus: 500 });
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    await send("Hi");

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach the ai/i);
  });

  describe("undo", () => {
    const aiBoard = () => {
      const board = structuredClone(sampleBoard);
      board.cards["card-1"].title = "Changed by AI";
      return board;
    };

    it("undoes the AI's change", async () => {
      const { fetchMock } = await renderBoard({
        chatResponse: { reply: "Done", board: aiBoard(), undoRevisionId: null },
      });
      await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
      await send("Rename the first card");
      await screen.findByText("Changed by AI");

      await userEvent.click(screen.getByRole("button", { name: /undo ai change/i }));
      expect(await screen.findByText("Align roadmap themes")).toBeInTheDocument();
      expect(screen.queryByText("Changed by AI")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /undo ai change/i })).not.toBeInTheDocument();
      // The fake backend's revision 1 is the board before the AI change
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/boards/1/revisions/1/restore",
        expect.anything()
      );
    });

    it("hides undo once the board is edited by hand", async () => {
      await renderBoard({
        chatResponse: { reply: "Done", board: aiBoard(), undoRevisionId: null },
      });
      await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
      await send("Rename the first card");
      await screen.findByRole("button", { name: /undo ai change/i });

      await userEvent.click(screen.getByRole("button", { name: "Archive Gather customer signals" }));
      expect(screen.queryByRole("button", { name: /undo ai change/i })).not.toBeInTheDocument();
    });

    it("offers no undo when the AI changed nothing", async () => {
      await renderBoard();
      await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
      await send("Hi");
      await screen.findByText("Hello from the AI");
      expect(screen.queryByRole("button", { name: /undo ai change/i })).not.toBeInTheDocument();
    });
  });
});
