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
      chatResponse: { reply: "**Done**\n\n- first\n- second", board: null },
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
    const { savedBoards } = await renderBoard({ chatResponse: { reply: "Done", board } });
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
});
