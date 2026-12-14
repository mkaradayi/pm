import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountDialog } from "@/components/AccountDialog";
import { mockApi } from "@/test/api";

const renderDialog = () => {
  const api = mockApi();
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  render(<AccountDialog username="user" onClose={onClose} onDeleted={onDeleted} />);
  return { ...api, onClose, onDeleted };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AccountDialog", () => {
  it("shows the username", () => {
    renderDialog();
    expect(screen.getByRole("dialog", { name: "Account" })).toHaveTextContent(
      "Signed in as user"
    );
  });

  it("changes the password", async () => {
    const { fetchMock } = renderDialog();
    await userEvent.type(screen.getByLabelText("Current password"), "password");
    await userEvent.type(screen.getByLabelText("New password"), "new-password");
    await userEvent.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByRole("status")).toHaveTextContent("Password changed.");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/password",
      expect.objectContaining({
        body: JSON.stringify({ currentPassword: "password", newPassword: "new-password" }),
      })
    );
  });

  it("shows an error when the current password is wrong", async () => {
    renderDialog();
    await userEvent.type(screen.getByLabelText("Current password"), "wrong-one");
    await userEvent.type(screen.getByLabelText("New password"), "new-password");
    await userEvent.click(screen.getByRole("button", { name: /change password/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(/current password is wrong/i);
  });

  it("deletes the account", async () => {
    const { onDeleted } = renderDialog();
    await userEvent.type(screen.getByLabelText("Password to confirm"), "password");
    await userEvent.click(screen.getByRole("button", { name: /delete account/i }));
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it("does not delete the account with a wrong password", async () => {
    const { onDeleted } = renderDialog();
    await userEvent.type(screen.getByLabelText("Password to confirm"), "nope");
    await userEvent.click(screen.getByRole("button", { name: /delete account/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/wrong password/i);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("closes with the close button, the backdrop and Escape", async () => {
    const { onClose } = renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(screen.getByRole("dialog").parentElement!);
    await userEvent.type(screen.getByLabelText("Current password"), "{Escape}");
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
