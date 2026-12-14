import type { BoardSummary, ChatResponse, Overview, RevisionSummary } from "@/lib/api";
import { DONE_COLUMN_ID, type BoardData } from "@/lib/kanban";
import { sampleBoard } from "@/test/board";

const jsonResponse = (status: number, body: unknown, version?: number) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: version === undefined ? {} : { ETag: `"${version}"` },
  });

type MockApiOptions = {
  signedIn?: boolean;
  chatStatus?: number;
  chatResponse?: ChatResponse;
  // Extra boards after "My Board" (id 1, the sample board); each starts empty
  extraBoards?: string[];
};

const emptyBoard = (): BoardData => ({
  columns: sampleBoard.columns.map((column) => ({ ...column, cardIds: [] })),
  cards: {},
});

// Stubs global fetch with a fake backend that keeps boards in memory.
// The password of every account is "password"; the username "taken" is taken.
export const mockApi = ({
  signedIn = true,
  chatStatus = 200,
  chatResponse = { reply: "Hello from the AI", board: null, undoRevisionId: null },
  extraBoards = [],
}: MockApiOptions = {}) => {
  let nextId = 1;
  type Revision = RevisionSummary & { data: BoardData };
  const boards = new Map<
    number,
    { name: string; data: BoardData; version: number; revisions: Revision[] }
  >();
  // Like the backend, without merging quick user saves
  let nextRevisionId = 1;
  const addRevision = (boardId: number, source: Revision["source"]) => {
    const board = boards.get(boardId)!;
    const id = nextRevisionId++;
    board.revisions.unshift({
      id,
      source,
      createdAt: `2026-01-01T00:00:${String(id).padStart(2, "0")}+00:00`,
      cardCount: Object.values(board.data.cards).filter((card) => !card.archived).length,
      data: structuredClone(board.data),
    });
    return id;
  };
  const addBoard = (name: string, data: BoardData) => {
    const id = nextId++;
    boards.set(id, { name, data, version: 1, revisions: [] });
    addRevision(id, "create");
    return summary(id);
  };
  const summary = (id: number): BoardSummary => {
    const { name, data } = boards.get(id)!;
    return {
      id,
      name,
      cardCount: Object.values(data.cards).filter((card) => !card.archived).length,
      updatedAt: "2026-01-01T00:00:00+00:00",
    };
  };
  // Same rules as the backend's GET /api/overview
  const overview = (): Overview => {
    const ids = [...boards.keys()];
    const dueCards = ids.flatMap((id) => {
      const { name, data } = boards.get(id)!;
      return data.columns
        .filter((column) => column.id !== DONE_COLUMN_ID)
        .flatMap((column) =>
          column.cardIds
            .map((cardId) => data.cards[cardId])
            .filter((card) => card.dueDate && !card.archived)
            .map((card) => ({
              boardId: id,
              boardName: name,
              cardId: card.id,
              title: card.title,
              priority: card.priority,
              dueDate: card.dueDate!,
              columnTitle: column.title,
            }))
        );
    });
    dueCards.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.boardId - b.boardId);
    return {
      boards: ids.map((id) => {
        const { data } = boards.get(id)!;
        return {
          ...summary(id),
          columns: data.columns.map((column) => ({
            id: column.id,
            title: column.title,
            cardCount: column.cardIds.filter((cardId) => !data.cards[cardId].archived).length,
          })),
        };
      }),
      dueCards,
    };
  };
  addBoard("My Board", structuredClone(sampleBoard));
  extraBoards.forEach((name) => addBoard(name, emptyBoard()));

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(init.body as string) : undefined;

    if (url === "/api/me") {
      return signedIn
        ? jsonResponse(200, { id: 1, username: "user" })
        : jsonResponse(401, {});
    }
    if (url === "/api/login") {
      return body.password === "password"
        ? jsonResponse(200, { id: 1, username: body.username })
        : jsonResponse(401, {});
    }
    if (url === "/api/register") {
      if (body.username === "taken") return jsonResponse(409, {});
      if (body.password.length < 8) return jsonResponse(422, {});
      return jsonResponse(201, { id: 2, username: body.username });
    }
    if (url === "/api/account/password") {
      return body.currentPassword === "password"
        ? jsonResponse(200, { ok: true })
        : jsonResponse(403, {});
    }
    if (url === "/api/account/delete") {
      return body.password === "password"
        ? jsonResponse(200, { ok: true })
        : jsonResponse(403, {});
    }
    if (url === "/api/overview") {
      return jsonResponse(200, overview());
    }
    if (url === "/api/boards") {
      if (method === "POST") return jsonResponse(201, addBoard(body.name, emptyBoard()));
      return jsonResponse(200, [...boards.keys()].map(summary));
    }
    const match = url.match(/^\/api\/boards\/(\d+)(\/.*)?$/);
    if (match) {
      const id = Number(match[1]);
      const board = boards.get(id);
      const rest = match[2] ?? "";
      if (!board) return jsonResponse(404, {});
      if (rest === "/chat") {
        if (chatStatus !== 200 || !chatResponse.board) {
          return jsonResponse(chatStatus, chatResponse);
        }
        const undoRevisionId = board.revisions[0].id;
        board.data = structuredClone(chatResponse.board);
        board.version++;
        addRevision(id, "ai");
        return jsonResponse(200, { ...chatResponse, undoRevisionId }, board.version);
      }
      if (rest === "/revisions") {
        return jsonResponse(
          200,
          board.revisions.map(({ id, source, createdAt, cardCount }) => ({
            id,
            source,
            createdAt,
            cardCount,
          }))
        );
      }
      const restore = rest.match(/^\/revisions\/(\d+)\/restore$/);
      if (restore) {
        const revision = board.revisions.find((r) => r.id === Number(restore[1]));
        if (!revision) return jsonResponse(404, {});
        board.data = structuredClone(revision.data);
        board.version++;
        addRevision(id, "restore");
        return jsonResponse(200, structuredClone(board.data), board.version);
      }
      if (method === "GET") {
        return jsonResponse(200, structuredClone(board.data), board.version);
      }
      if (method === "PUT") {
        const ifMatch = (init?.headers as Record<string, string>)["If-Match"];
        if (ifMatch && ifMatch !== `"${board.version}"`) return jsonResponse(412, {});
        board.data = body;
        board.version++;
        addRevision(id, "user");
        return jsonResponse(200, body, board.version);
      }
      if (method === "PATCH") {
        board.name = body.name;
        return jsonResponse(200, summary(id));
      }
      if (method === "DELETE") {
        boards.delete(id);
        return jsonResponse(204, null);
      }
    }
    return jsonResponse(200, { ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);

  const callsTo = (pattern: RegExp, method?: string) =>
    fetchMock.mock.calls.filter(
      ([url, init]) => pattern.test(url) && (!method || init?.method === method)
    );

  // Every board sent with PUT /api/boards/<id>, in order
  const savedBoards = (): BoardData[] =>
    callsTo(/^\/api\/boards\/\d+$/, "PUT").map(([, init]) =>
      JSON.parse(init?.body as string)
    );

  const chatRequests = () =>
    callsTo(/\/chat$/).map(([url, init]) => ({
      url,
      ...JSON.parse(init?.body as string),
    }));

  // Another tab (or the AI) saves the board: bumps its version
  const changeElsewhere = (id: number, change: (data: BoardData) => void) => {
    const board = boards.get(id)!;
    change(board.data);
    board.version++;
    addRevision(id, "user");
  };

  return { fetchMock, boards, callsTo, savedBoards, chatRequests, changeElsewhere };
};
