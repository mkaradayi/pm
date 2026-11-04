import type { BoardData } from "@/lib/kanban";

const sendJson = (method: string, url: string, body?: unknown) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const postJson = (url: string, body?: unknown) => sendJson("POST", url, body);

export const getBoard = async (): Promise<BoardData> => {
  const response = await fetch("/api/board");
  return response.json();
};

// Saves run one after another so the last change always wins on the server
let lastSave: Promise<unknown> = Promise.resolve();

export const saveBoard = (board: BoardData) => {
  lastSave = lastSave
    .catch(() => undefined)
    .then(() => sendJson("PUT", "/api/board", board));
  return lastSave;
};

export const getMe = async (): Promise<string | null> => {
  const response = await fetch("/api/me");
  if (!response.ok) {
    return null;
  }
  return (await response.json()).username;
};

export const login = async (username: string, password: string) => {
  const response = await postJson("/api/login", { username, password });
  return response.ok;
};

export const logout = async () => {
  await postJson("/api/logout");
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatResponse = { reply: string; board: BoardData | null };

export const sendChat = async (
  message: string,
  history: ChatMessage[]
): Promise<ChatResponse> => {
  // Let pending saves land first so the AI sees the latest board
  await lastSave.catch(() => undefined);
  const response = await postJson("/api/chat", { message, history });
  if (!response.ok) {
    throw new Error(`Chat failed with status ${response.status}`);
  }
  return response.json();
};
