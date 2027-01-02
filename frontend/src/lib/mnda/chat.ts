import { formatDate } from "./document";
import { toIsoDate, type MndaForm, type PartyDetails, type PartyKey } from "./form";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** The AI's changes: a missing field is unchanged and an empty one is cleared. */
export type MndaUpdates = Partial<Omit<MndaForm, PartyKey>> &
  Partial<Record<PartyKey, Partial<PartyDetails>>>;

/** An error whose message can be shown to the user. */
export class ChatError extends Error {}

// Older messages can be dropped, as the form holds everything agreed so far.
const MAX_HISTORY = 30;
// The server rejects longer messages, so a long reply would block the rest of the conversation.
const MAX_CONTENT_LENGTH = 10_000;
const TIMEOUT_MS = 30_000;

/** Written by the app rather than the AI, so the suggested values are always mentioned. */
export function createGreeting(form: MndaForm): ChatMessage {
  return {
    role: "assistant",
    content: [
      "Hi! I'll help you draft a Mutual NDA. I've suggested some values to start with:",
      "",
      `• Purpose: ${form.purpose}`,
      `• Effective date: ${formatDate(form.effectiveDate)}`,
      "• MNDA term: 1 year",
      "• Term of confidentiality: 1 year",
      "",
      "Tell me if you'd like to change any of them. To begin, which two companies is this agreement between, and which one is yours?",
    ].join("\n"),
  };
}

export function applyUpdates(form: MndaForm, { party1, party2, ...fields }: MndaUpdates): MndaForm {
  const merged = { ...form, ...fields };
  return {
    ...merged,
    // The AI may clear the years of an open-ended term, but the agreement still shows that option.
    mndaTermYears: merged.mndaTerm === "fixed" ? merged.mndaTermYears : form.mndaTermYears,
    confidentialityTermYears:
      merged.confidentialityTerm === "fixed" ? merged.confidentialityTermYears : form.confidentialityTermYears,
    party1: { ...form.party1, ...party1 },
    party2: { ...form.party2, ...party2 },
  };
}

/** Sends the conversation to the AI and returns its reply, or throws a ChatError. */
export async function requestReply(
  messages: ChatMessage[],
  form: MndaForm,
  errors: string[],
): Promise<{ reply: string; updates: MndaUpdates }> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: messages
          .slice(-MAX_HISTORY)
          .map(({ role, content }) => ({ role, content: content.slice(0, MAX_CONTENT_LENGTH) })),
        form,
        errors,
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
