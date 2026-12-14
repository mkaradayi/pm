import type { BoardData, Priority } from "@/lib/kanban";

export type BoardSummary = {
  id: number;
  name: string;
  cardCount: number;
  updatedAt: string;
};

const sendJson = (
  method: string,
  url: string,
  body?: unknown,
  headers: Record<string, string> = {}
) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const postJson = (url: string, body?: unknown) => sendJson("POST", url, body);

const json = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
};

// Auth and account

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

// Returns an error message, or null when the account was created (and signed in)
export const register = async (
  username: string,
  password: string
): Promise<string | null> => {
  const response = await postJson("/api/register", { username, password });
  if (response.ok) {
    return null;
  }
  if (response.status === 409) {
    return "That username is already taken.";
  }
  return "Username must be 3-32 letters, digits, '.', '_' or '-', and the password at least 8 characters.";
};

export const logout = async () => {
  await postJson("/api/logout");
};

// Returns an error message, or null on success
export const changePassword = async (
  currentPassword: string,
  newPassword: string
): Promise<string | null> => {
  const response = await postJson("/api/account/password", {
    currentPassword,
    newPassword,
  });
  if (response.ok) {
    return null;
  }
  return response.status === 403
    ? "Current password is wrong."
    : "The new password must be at least 8 characters.";
};

export const deleteAccount = async (password: string): Promise<boolean> => {
  const response = await postJson("/api/account/delete", { password });
  return response.ok;
};

// Boards

export const listBoards = async (): Promise<BoardSummary[]> =>
  json(await fetch("/api/boards"));

export const createBoard = async (name: string): Promise<BoardSummary> =>
  json(await postJson("/api/boards", { name }));

export const renameBoard = async (id: number, name: string): Promise<BoardSummary> =>
  json(await sendJson("PATCH", `/api/boards/${id}`, { name }));

export const deleteBoard = async (id: number) => {
  const response = await sendJson("DELETE", `/api/boards/${id}`);
  if (!response.ok) {
    throw new Error(`Delete failed with status ${response.status}`);
  }
};

// Each board's version (the ETag of the last response that returned it). Saves
// send it in If-Match; the backend answers 412 if the board changed since.
const versions = new Map<number, string>();
// Boards whose save was rejected; their queued saves are stale until reloaded
const conflicted = new Set<number>();

const remember = (id: number, response: Response) => {
  const version = response.headers.get("ETag");
  if (version) {
    versions.set(id, version);
  }
};

// The board was changed elsewhere (another tab or the AI); reload it
export class BoardChangedError extends Error {}

export const getBoard = async (id: number): Promise<BoardData> => {
  const response = await fetch(`/api/boards/${id}`);
  remember(id, response);
  conflicted.delete(id);
  return json(response);
};

// Saves run one after another, each based on the version the previous one returned
let lastSave: Promise<unknown> = Promise.resolve();

export const saveBoard = (id: number, board: BoardData) => {
  const save = lastSave
    .catch(() => undefined)
    .then(async () => {
      if (conflicted.has(id)) {
        throw new BoardChangedError();
      }
      const version = versions.get(id);
      const response = await sendJson(
        "PUT",
        `/api/boards/${id}`,
        board,
        version ? { "If-Match": version } : {}
      );
      if (response.status === 412) {
        conflicted.add(id);
        throw new BoardChangedError();
      }
      remember(id, response);
    });
  lastSave = save;
  return save;
};

// Board history

export type RevisionSummary = {
  id: number;
  source: "create" | "user" | "ai" | "restore";
  createdAt: string;
  cardCount: number;
};

export const listRevisions = async (boardId: number): Promise<RevisionSummary[]> => {
  // Include the latest edits
  await lastSave.catch(() => undefined);
  return json(await fetch(`/api/boards/${boardId}/revisions`));
};

export const restoreRevision = async (
  boardId: number,
  revisionId: number
): Promise<BoardData> => {
  await lastSave.catch(() => undefined);
  const response = await postJson(`/api/boards/${boardId}/revisions/${revisionId}/restore`);
  remember(boardId, response);
  return json(response);
};

// Overview of all boards

export type BoardOverview = {
  id: number;
  name: string;
  updatedAt: string;
  cardCount: number;
  columns: { id: string; title: string; cardCount: number }[];
};

export type DueCard = {
  boardId: number;
  boardName: string;
  cardId: string;
  title: string;
  priority: Priority | null;
  dueDate: string;
  columnTitle: string;
};

// dueCards: cards with a due date outside the Done column, earliest first
export type Overview = { boards: BoardOverview[]; dueCards: DueCard[] };

export const getOverview = async (): Promise<Overview> =>
  json(await fetch("/api/overview"));

// AI chat

export type ChatMessage = { role: "user" | "assistant"; content: string };

// undoRevisionId: restoring it undoes the AI's change (null when nothing changed)
export type ChatResponse = {
  reply: string;
  board: BoardData | null;
  undoRevisionId: number | null;
};

export const sendChat = async (
  boardId: number,
  message: string,
  history: ChatMessage[]
): Promise<ChatResponse> => {
  // Let pending saves land first so the AI sees the latest board
  await lastSave.catch(() => undefined);
  const response = await postJson(`/api/boards/${boardId}/chat`, { message, history });
  remember(boardId, response);
  return json(response);
};
