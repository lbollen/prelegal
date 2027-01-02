import { useEffect, useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from "react";
import type { ChatMessage } from "@/lib/documents/chat";
import { CONTROL, PrimaryButton } from "./fields";

const MAX_MESSAGE_LENGTH = 4000;

const BUBBLE = "w-fit max-w-[90%] rounded px-3 py-2 break-words whitespace-pre-wrap";
const BUBBLE_STYLES = {
  assistant: "bg-zinc-100",
  user: "ml-auto bg-brand-navy text-white",
};

interface Props {
  messages: ChatMessage[];
  isPending: boolean;
  error?: string;
  onSend: (text: string) => void;
  onRetry: () => void;
}

export function ChatPanel({ messages, isPending, error, onSend, onRetry }: Props) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const canSend = draft.trim() !== "" && !isPending;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, isPending, error]);

  function send() {
    if (!canSend) return;
    onSend(draft.trim());
    setDraft("");
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event: KeyboardEvent) {
    // While composing, e.g. Japanese text, Enter confirms the characters.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded border border-zinc-300 bg-white">
      <div
        ref={logRef}
        role="log"
        aria-label="Conversation"
        tabIndex={0}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm"
      >
        {messages.map((message, index) => (
          <p key={index} className={`${BUBBLE} ${BUBBLE_STYLES[message.role]}`}>
            <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
            {message.content}
          </p>
        ))}
        {isPending && <p className="text-brand-gray">The assistant is typing…</p>}
        {error && (
          <div role="alert" className="text-red-700">
            {error}{" "}
            <button type="button" onClick={onRetry} className="font-medium underline">
              Try again
            </button>
          </div>
        )}
      </div>
      <form onSubmit={handleSubmit} className="space-y-2 border-t border-zinc-200 p-3">
        <label htmlFor={id} className="sr-only">
          Your message
        </label>
        <textarea
          id={id}
          rows={2}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder="Type your message. Press Enter to send."
          className={`${CONTROL} resize-none`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <PrimaryButton type="submit" disabled={!canSend}>
          Send
        </PrimaryButton>
      </form>
    </div>
  );
}
