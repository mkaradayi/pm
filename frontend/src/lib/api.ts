const postJson = (url: string, body?: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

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
