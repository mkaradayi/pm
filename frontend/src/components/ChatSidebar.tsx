import { useEffect, useRef, useState, type FormEvent } from "react";
import clsx from "clsx";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { sendChat, type ChatMessage } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { CloseIcon, SendIcon, SparklesIcon } from "@/components/icons";

type ChatSidebarProps = {
  boardId: number;
  isOpen: boolean;
  onClose: () => void;
  // undoRevisionId: restoring it undoes the AI's change
  onBoardChange: (board: BoardData, undoRevisionId: number | null) => void;
  // Whether the last AI change can still be undone (the board was not edited since)
  canUndo: boolean;
  onUndo: () => void;
};

export const ChatSidebar = ({
  boardId,
  isOpen,
  onClose,
  onBoardChange,
  canUndo,
  onUndo,
}: ChatSidebarProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, isLoading, isOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = input.trim();
    if (!message) {
      return;
    }
    setInput("");
    setError("");
    setIsLoading(true);
    setMessages([...messages, { role: "user", content: message }]);
    try {
      const { reply, board, undoRevisionId } = await sendChat(boardId, message, messages);
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      if (board) {
        onBoardChange(board, undoRevisionId);
      }
    } catch {
      setError("Could not reach the AI. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <aside
      aria-label="AI chat"
      className="fixed inset-0 z-40 flex flex-col bg-white shadow-[var(--shadow)] sm:left-auto sm:w-96 sm:border-l sm:border-[var(--stroke)] lg:static lg:shrink-0 lg:shadow-none"
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-[var(--accent-yellow)] px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--primary-blue)] text-white">
            <SparklesIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold leading-tight text-[var(--navy-dark)]">
              AI Assistant
            </h2>
            <p className="text-xs text-[var(--gray-text)]">Creates, edits and moves cards</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          title="Close"
          className="rounded-full p-2 text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
        {messages.length === 0 && (
          <p className="text-sm leading-6 text-[var(--gray-text)]">
            Ask me to create, edit or move cards on your board.
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={index}
            className={clsx(
              "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-6",
              message.role === "user"
                ? "self-end whitespace-pre-wrap rounded-br-md bg-[var(--primary-blue)] text-white"
                : "chat-markdown self-start rounded-bl-md bg-[var(--surface)] text-[var(--navy-dark)]"
            )}
          >
            {message.role === "user" ? (
              message.content
            ) : (
              <Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown>
            )}
          </div>
        ))}
        {canUndo && !isLoading && (
          <button
            type="button"
            onClick={onUndo}
            className="self-start rounded-full border border-[var(--secondary-purple)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--secondary-purple)] transition hover:bg-[var(--secondary-purple)] hover:text-white"
          >
            Undo AI change
          </button>
        )}
        {isLoading && (
          <p className="self-start text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
            Thinking...
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-[var(--secondary-purple)]">
            {error}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[var(--stroke)] p-4">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          aria-label="Message"
          placeholder="Ask the AI..."
          className="min-w-0 flex-1 rounded-full border border-[var(--stroke-strong)] bg-white px-4 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
        />
        <button
          type="submit"
          disabled={isLoading}
          aria-label="Send"
          title="Send"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--secondary-purple)] text-white transition hover:brightness-110 disabled:opacity-50"
        >
          <SendIcon className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
};
