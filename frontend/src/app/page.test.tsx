import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import { mockApi } from "@/test/api";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const fillCredentials = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
};

const signIn = async (password: string) => {
  await fillCredentials("user", password);
  await userEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
};

const boardHeading = () => screen.findByRole("heading", { name: "My Board" });

describe("Home", () => {
  it("shows the login form when signed out", async () => {
    mockApi({ signedIn: false });
    render(<Home />);
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Boards" })).not.toBeInTheDocument();
  });

  it("shows the workspace when already signed in", async () => {
    mockApi();
    render(<Home />);
    expect(await boardHeading()).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Boards" })).toHaveTextContent("user");
  });

  it("shows an error on wrong credentials", async () => {
    mockApi({ signedIn: false });
    render(<Home />);
    await signIn("wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid username or password/i
    );
    expect(screen.queryByRole("heading", { name: "My Board" })).not.toBeInTheDocument();
  });

  it("signs in and out", async () => {
    const { fetchMock } = mockApi({ signedIn: false });
    render(<Home />);
    await signIn("password");
    expect(await boardHeading()).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/logout", expect.anything());
  });

  it("creates an account", async () => {
    const { fetchMock } = mockApi({ signedIn: false });
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /create an account/i }));
    expect(screen.getByRole("heading", { name: "Create account" })).toBeInTheDocument();
    await fillCredentials("alice", "password");
    await userEvent.click(screen.getByRole("button", { name: /^create account$/i }));

    expect(await boardHeading()).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Boards" })).toHaveTextContent("alice");
    expect(fetchMock).toHaveBeenCalledWith("/api/register", expect.anything());
  });

  it("shows an error when the username is taken", async () => {
    mockApi({ signedIn: false });
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /create an account/i }));
    await fillCredentials("taken", "password");
    await userEvent.click(screen.getByRole("button", { name: /^create account$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already taken/i);
    // Switching back to sign in clears the error
    await userEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("returns to the login form after deleting the account", async () => {
    mockApi();
    render(<Home />);
    await boardHeading();
    await userEvent.click(screen.getByRole("button", { name: /account/i }));
    await userEvent.type(screen.getByLabelText("Password to confirm"), "password");
    await userEvent.click(screen.getByRole("button", { name: /delete account/i }));
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
  });
});
