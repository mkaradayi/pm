import type { BoardData } from "@/lib/kanban";
import { sampleBoard } from "@/test/board";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

// Stubs global fetch with a fake backend. Returns the mock and a helper that
// lists every board sent with PUT /api/board, in order.
export const mockApi = ({ signedIn = true } = {}) => {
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
    return jsonResponse(200, { ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);

  const savedBoards = (): BoardData[] =>
    fetchMock.mock.calls
      .filter(([url, init]) => url === "/api/board" && init?.method === "PUT")
      .map(([, init]) => JSON.parse(init?.body as string));

  return { fetchMock, savedBoards };
};
