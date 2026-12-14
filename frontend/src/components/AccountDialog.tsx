import { useState, type FormEvent } from "react";
import { changePassword, deleteAccount } from "@/lib/api";
import { CloseIcon } from "@/components/icons";

type AccountDialogProps = {
  username: string;
  onClose: () => void;
  onDeleted: () => void;
};

const inputClass =
  "w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";

const sectionTitle =
  "text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]";

export const AccountDialog = ({ username, onClose, onDeleted }: AccountDialogProps) => {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const error = await changePassword(currentPassword, newPassword);
    setPasswordMessage(error ?? "Password changed.");
    if (!error) {
      setCurrentPassword("");
      setNewPassword("");
    }
  };

  const handleDelete = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await deleteAccount(deletePassword)) {
      onDeleted();
    } else {
      setDeleteError("Wrong password.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(3,33,71,0.35)] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="max-h-full w-full max-w-md space-y-6 overflow-y-auto rounded-3xl bg-white p-6 shadow-[var(--shadow)]"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--navy-dark)]">
              Account
            </h2>
            <p className="text-sm text-[var(--gray-text)]">Signed in as {username}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-3">
          <h3 className={sectionTitle}>Change password</h3>
          <input
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            aria-label="Current password"
            placeholder="Current password"
            autoComplete="current-password"
            className={inputClass}
            required
          />
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            aria-label="New password"
            placeholder="New password (8+ characters)"
            autoComplete="new-password"
            minLength={8}
            className={inputClass}
            required
          />
          {passwordMessage && (
            <p role="status" className="text-sm font-medium text-[var(--primary-blue)]">
              {passwordMessage}
            </p>
          )}
          <button
            type="submit"
            className="rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
          >
            Change password
          </button>
        </form>

        <form
          onSubmit={handleDelete}
          className="space-y-3 border-t border-[var(--stroke)] pt-5"
        >
          <h3 className={sectionTitle}>Delete account</h3>
          <p className="text-sm text-[var(--gray-text)]">
            Permanently deletes your account and all your boards.
          </p>
          <input
            type="password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
            aria-label="Password to confirm"
            placeholder="Password"
            autoComplete="current-password"
            className={inputClass}
            required
          />
          {deleteError && (
            <p role="alert" className="text-sm font-medium text-[var(--secondary-purple)]">
              {deleteError}
            </p>
          )}
          <button
            type="submit"
            className="rounded-full border border-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--secondary-purple)] transition hover:bg-[var(--secondary-purple)] hover:text-white"
          >
            Delete account
          </button>
        </form>
      </div>
    </div>
  );
};
