// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MndaUpdates } from "@/lib/mnda/chat";
import { downloadMndaPdf } from "@/lib/mnda/download";
import { MndaCreator } from "./MndaCreator";

vi.mock("@/lib/mnda/download", () => ({ downloadMndaPdf: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const terms = { title: "Standard Terms", clauses: [], attribution: [] };

const answerWith = (updates: MndaUpdates, reply = "Noted.") =>
  fetchMock.mockResolvedValueOnce(Response.json({ reply, updates }));
const sentBody = (call: number) => JSON.parse(fetchMock.mock.calls[call][1]!.body as string);

const input = () => screen.getByLabelText<HTMLTextAreaElement>("Your message");
const downloadButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Download PDF" });
const preview = () => within(screen.getByRole("region", { name: "Agreement preview" }));

function say(text: string) {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.keyDown(input(), { key: "Enter" });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  render(<MndaCreator standardTerms={terms} />);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("MndaCreator", () => {
  it("opens with the suggested values and what is still needed, without calling the AI", () => {
    const log = screen.getByRole("log").textContent;
    expect(log).toContain("Evaluating whether to enter into a business relationship");
    expect(log).toContain("MNDA term: 1 year");
    expect(screen.getByText("Still needed (10)")).toBeTruthy();
    expect(downloadButton().disabled).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the conversation, form and errors, and applies the answer", async () => {
    answerWith({ party1: { company: "Acme" } }, "Who signs for Acme?");
    say("We are Acme");
    expect(input().value).toBe("");
    await screen.findByText("Who signs for Acme?");

    const body = sentBody(0);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/chat");
    expect(body.messages.at(-1)).toEqual({ role: "user", content: "We are Acme" });
    expect(body.form.party1).toEqual({ company: "", signatoryName: "", signatoryTitle: "", noticeAddress: "" });
    expect(body.errors).toContain("Party 1 company is required.");
    expect(body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(preview().getByText("Acme")).toBeTruthy();
    expect(screen.getByText("Still needed (9)")).toBeTruthy();
  });

  it("keeps earlier details, and clears a value when asked", async () => {
    answerWith({ governingLaw: "Delaware", party1: { company: "Acme", signatoryName: "Ada" } }, "First");
    say("Details");
    await screen.findByText("First");
    answerWith({ governingLaw: "", party1: { signatoryName: "Grace" } }, "Second");
    say("Corrections");
    await screen.findByText("Second");

    expect(preview().getByText("Acme")).toBeTruthy();
    expect(preview().getByText("Grace")).toBeTruthy();
    expect(screen.getByText("Governing law is required.")).toBeTruthy();
  });

  it("keeps the unused number of years when a term becomes open-ended", async () => {
    answerWith({ mndaTerm: "untilTerminated", mndaTermYears: "" }, "Done");
    say("Until someone ends it");
    await screen.findByText("Done");
    expect(preview().queryByText("[number of years]")).toBeNull();
  });

  it("allows downloading once everything is valid", async () => {
    const party = { company: "Acme", signatoryName: "Ada", signatoryTitle: "CEO", noticeAddress: "a@b.example" };
    answerWith({ governingLaw: "England", jurisdiction: "New Castle, DE", party1: party, party2: party }, "First");
    say("Everything");
    await screen.findByText("Governing law must be a US state.");
    expect(downloadButton().disabled).toBe(true);

    answerWith({ governingLaw: "Delaware" }, "Second");
    say("Delaware then");
    await screen.findByText(/Everything is filled in/);
    expect(sentBody(1).errors).toEqual(["Governing law must be a US state."]);
    fireEvent.click(downloadButton());
    await waitFor(() => expect(downloadMndaPdf).toHaveBeenCalledOnce());
  });

  it("can continue after a reply that is too long to send back", async () => {
    answerWith({}, "a".repeat(10_001));
    say("Explain everything");
    await screen.findByText(/^a+$/);
    answerWith({}, "Second");
    say("Thanks");
    await screen.findByText("Second");
    expect(sentBody(1).messages.at(-2).content).toHaveLength(10_000);
  });

  it("offers to retry a failed message without repeating it", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 502 }));
    say("We are Acme");
    const retry = await screen.findByRole("button", { name: "Try again" });
    answerWith({}, "Hello Acme");
    fireEvent.click(retry);
    await screen.findByText("Hello Acme");

    expect(sentBody(1)).toEqual(sentBody(0));
    expect(screen.getAllByText("We are Acme")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["the key is missing", () => Promise.resolve(new Response("{}", { status: 503 })), /OPENROUTER_API_KEY/],
    ["the connection fails", () => Promise.reject(new TypeError("Failed to fetch")), /can't be reached/],
    ["the answer is not JSON", () => Promise.resolve(new Response("<html>")), /can't be reached/],
  ])("explains when %s", async (_, respond, message) => {
    fetchMock.mockImplementationOnce(respond);
    say("Hi");
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
  });

  it("ignores blank messages, new lines and messages sent while waiting", async () => {
    say("   ");
    fireEvent.change(input(), { target: { value: "Hi" } });
    fireEvent.keyDown(input(), { key: "Enter", shiftKey: true });
    fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockReturnValue(new Promise(() => {}));
    say("First");
    say("Second");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(input().value).toBe("Second");
  });
});
