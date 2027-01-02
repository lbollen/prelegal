import { displayValue } from "./agreement";
import type { DocumentType } from "./definition";
import { isApplicable, toIsoDate, type Updates, type Values } from "./values";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** The document the user is working on, as sent to the AI. */
export interface Draft {
  document: string;
  values: Values;
  errors: string[];
}

export interface Answer {
  reply: string;
  /** The document that the user chose or switched to. */
  document?: string;
  /** Only present while drafting. */
  updates?: Updates;
}

/** An error whose message can be shown to the user. */
export class ChatError extends Error {}

// Older messages can be dropped, as the values hold everything agreed so far.
const MAX_HISTORY = 30;
// The server rejects longer messages, so a long reply would block the rest of the conversation.
const MAX_CONTENT_LENGTH = 10_000;
const TIMEOUT_MS = 30_000;

export const WELCOME: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I'll help you draft a legal agreement. What do you need it for? Describe your situation, or pick a document from the list.",
};

/** Written by the app rather than the AI, so the suggested values are always mentioned. */
export function createGreeting({ name, definition }: DocumentType, values: Values): ChatMessage {
  const suggestions = definition.fields
    .filter((field) => field.default && field.type !== "years" && isApplicable(definition, field, values.fields))
    .map((field) => {
      const value = displayValue(field, definition, values).map((run) => run.text).join("");
      return `• ${field.label}: ${value}`;
    });
  const [role1, role2] = definition.parties;
  const companies = [values.party1.company || "not known yet", values.party2.company || "not known yet"];
  const isCarriedOver = Boolean(values.party1.company || values.party2.company);
  const paragraphs = [`Let's draft your ${name}.`];
  if (suggestions.length > 0) {
    paragraphs.push(
      `I've filled in some values to start with. Tell me if you'd like to change any of them:\n${suggestions.join("\n")}`,
    );
  }
  paragraphs.push(
    isCarriedOver
      ? `These are the companies we have so far. Is this the right way round?\n• ${role1}: ${companies[0]}\n• ${role2}: ${companies[1]}`
      : `To begin, which two companies is it between, and which one is ${role1 === "Party 1" ? "yours" : `the ${role1}`}?`,
  );
  return { role: "assistant", content: paragraphs.join("\n\n") };
}

/** Sends the conversation to the AI and returns its reply, or throws a ChatError. */
export async function requestReply(
  messages: ChatMessage[],
  draft: Draft | null,
): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: messages
          .slice(-MAX_HISTORY)
          .map(({ role, content }) => ({ role, content: content.slice(0, MAX_CONTENT_LENGTH) })),
        draft,
        today: toIsoDate(new Date()),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return await response.json();
  } catch {
    throw new ChatError("The assistant can't be reached. Check your connection and try again.");
  }
  throw new ChatError(
    response.status === 503
      ? "The assistant isn't set up: OPENROUTER_API_KEY is missing on the server."
      : "The assistant couldn't reply. Please try again.",
  );
}
