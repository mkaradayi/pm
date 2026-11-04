import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

const mockFetch = (signedIn: boolean) => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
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
    return jsonResponse(200, { ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const signIn = async (password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
};

describe("Home", () => {
  it("shows the login form when signed out", async () => {
    mockFetch(false);
    render(<Home />);
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(screen.queryByText("Kanban Studio")).not.toBeInTheDocument();
  });

  it("shows the board when already signed in", async () => {
    mockFetch(true);
    render(<Home />);
    expect(await screen.findByText("Kanban Studio")).toBeInTheDocument();
  });

  it("shows an error on wrong credentials", async () => {
    mockFetch(false);
    render(<Home />);
    await signIn("wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid username or password/i
    );
    expect(screen.queryByText("Kanban Studio")).not.toBeInTheDocument();
  });

  it("signs in and out", async () => {
    const fetchMock = mockFetch(false);
    render(<Home />);
    await signIn("password");
    expect(await screen.findByText("Kanban Studio")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/logout", expect.anything());
  });
});
