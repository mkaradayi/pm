import { useState, type FormEvent } from "react";
import { login, register } from "@/lib/api";

type LoginFormProps = {
  onLogin: (username: string) => void;
};

export const LoginForm = ({ onLogin }: LoginFormProps) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isRegistering) {
      const registerError = await register(username.trim(), password);
      if (registerError) {
        setError(registerError);
      } else {
        onLogin(username.trim());
      }
    } else if (await login(username, password)) {
      onLogin(username);
    } else {
      setError("Invalid username or password.");
    }
  };

  const toggleMode = () => {
    setIsRegistering(!isRegistering);
    setError("");
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-5 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)]"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
            Kanban Studio
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--navy-dark)]">
            {isRegistering ? "Create account" : "Sign in"}
          </h1>
        </div>
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          aria-label="Username"
          placeholder="Username"
          autoComplete="username"
          className="w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
          required
        />
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-label="Password"
          placeholder="Password"
          autoComplete={isRegistering ? "new-password" : "current-password"}
          minLength={isRegistering ? 8 : undefined}
          className="w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
          required
        />
        {error && (
          <p role="alert" className="text-sm font-medium text-[var(--secondary-purple)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="w-full rounded-full bg-[var(--secondary-purple)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
        >
          {isRegistering ? "Create account" : "Sign in"}
        </button>
        <p className="text-center text-sm text-[var(--gray-text)]">
          {isRegistering ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={toggleMode}
            className="font-semibold text-[var(--primary-blue)] hover:underline"
          >
            {isRegistering ? "Sign in" : "Create an account"}
          </button>
        </p>
      </form>
    </main>
  );
};
