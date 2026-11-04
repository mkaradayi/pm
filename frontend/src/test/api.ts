import type { ChatResponse } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { sampleBoard } from "@/test/board";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

type MockApiOptions = {
  signedIn?: boolean;
  chatStatus?: number;
  chatResponse?: ChatResponse;
};

// Stubs global fetch with a fake backend. Returns the mock and a helper that
// lists every board sent with PUT /api/board, in order.
export const mockApi = ({
  signedIn = true,
  chatStatus = 200,
  chatResponse = { reply: "Hello from the AI", board: null },
}: MockApiOptions = {}) => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === "/api/me") {
      return signedIn
        ? jsonResponse(200, { username: "user" })
        : jsonResponse(401, {});
    }
    if (url === "/api/login") {
      const { password } = JSON.parse(init?.body as string);
      return password === "password"
        ? jsonResponse(200, { username: "user" })
        : jsonResponse(401, {});
    }
    if (url === "/api/board" && method === "GET") {
      return jsonResponse(200, structuredClone(sampleBoard));
    }
    if (url === "/api/board" && method === "PUT") {
      return jsonResponse(200, JSON.parse(init?.body as string));
    }
    if (url === "/api/chat") {
      return jsonResponse(chatStatus, chatResponse);
    }
    return jsonResponse(200, { ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);

  const savedBoards = (): BoardData[] =>
    fetchMock.mock.calls
      .filter(([url, init]) => url === "/api/board" && init?.method === "PUT")
      .map(([, init]) => JSON.parse(init?.body as string));

  const chatRequests = () =>
    fetchMock.mock.calls
      .filter(([url]) => url === "/api/chat")
      .map(([, init]) => JSON.parse(init?.body as string));

  return { fetchMock, savedBoards, chatRequests };
};
