// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { downloadPdf } from "@/lib/documents/download";
import { loadDocumentTypes } from "@/lib/documents/load";
import type { Updates } from "@/lib/documents/values";
import { DocumentCreator } from "./DocumentCreator";

vi.mock("@/lib/documents/download", () => ({ downloadPdf: vi.fn() }));

const documentTypes = loadDocumentTypes(path.join(__dirname, "../../.."));
const fetchMock = vi.fn<typeof fetch>();

const answerWith = (reply: string, updates: Partial<Updates> = {}, document?: string) =>
  fetchMock.mockResolvedValueOnce(
    Response.json({ reply, document, updates: { fields: {}, party1: {}, party2: {}, ...updates } }),
  );
const choose = (document: string) => fetchMock.mockResolvedValueOnce(Response.json({ reply: "Sure.", document }));
const sentBody = (call: number) => JSON.parse(fetchMock.mock.calls[call][1]!.body as string);

const input = () => screen.getByLabelText<HTMLTextAreaElement>("Your message");
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const downloadButton = () => button("Download PDF");
const preview = () => within(screen.getByRole("region", { name: "Agreement preview" }));
const log = () => screen.getByRole("log").textContent;

const NDA = /^Mutual Non-Disclosure Agreement/;
const PILOT = /^Pilot Agreement/;
const PARTY = { company: "Acme", signatoryName: "Ada", signatoryTitle: "CEO", noticeAddress: "a@b.example" };

function say(text: string) {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.keyDown(input(), { key: "Enter" });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  render(<DocumentCreator documentTypes={documentTypes} />);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("choosing a document", () => {
  it("lists every document, without calling the AI", () => {
    expect(within(screen.getByRole("region", { name: "Documents" })).getAllByRole("button")).toHaveLength(11);
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens a document from the list with its suggested values, without calling the AI", () => {
    fireEvent.click(button(NDA));
    expect(log()).toContain("Evaluating whether to enter into a business relationship");
    expect(screen.getByText("Still needed (10)")).toBeTruthy();
    expect(downloadButton().disabled).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets the AI answer without choosing, such as for an unsupported document", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ reply: "I can't generate that." }));
    say("I need a will");
    await screen.findByText("I can't generate that.");
    expect(sentBody(0).draft).toBeNull();
    expect(screen.getByRole("region", { name: "Documents" })).toBeTruthy();
  });

  it("asks again with the chosen document, so that details in the message are used", async () => {
    choose("pilot");
    answerWith("Who signs for Acme?", { party1: { company: "Acme" } });
    say("Acme wants to offer a pilot");
    await screen.findByText("Who signs for Acme?");

    expect(sentBody(1).messages).toEqual(sentBody(0).messages);
    expect(sentBody(1).draft.document).toBe("pilot");
    expect(log()).not.toContain("Sure.");
    expect(preview().getByText("Acme")).toBeTruthy();
    expect(preview().getByText("PROVIDER")).toBeTruthy();
  });

  it("continues with the chosen document if the second request fails", async () => {
    choose("pilot");
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 502 }));
    say("A pilot please");
    const retry = await screen.findByRole("button", { name: "Try again" });
    answerWith("Here we go");
    fireEvent.click(retry);
    await screen.findByText("Here we go");
    expect(sentBody(2).draft.document).toBe("pilot");
  });
});

describe("switching documents", () => {
  it("carries over shared details, and keeps each draft", async () => {
    fireEvent.click(button(NDA));
    answerWith("First", { fields: { jurisdiction: "Dover, DE", governingLaw: "Delaware" }, party1: PARTY });
    say("Details");
    await screen.findByText("First");

    choose("pilot");
    answerWith("Second", { fields: { governingLaw: "Texas" } });
    say("Make it a pilot, under Texas law");
    await screen.findByText("Second");
    expect(sentBody(2).draft.values).toMatchObject({ fields: { governingLaw: "Delaware" }, party1: PARTY });

    fireEvent.click(button("Change document"));
    fireEvent.click(button(NDA));
    expect(preview().getByText("Dover, DE")).toBeTruthy();
    expect(preview().getByText("Texas")).toBeTruthy();
    expect(log()).toContain("Party 1: Acme");
  });

  it("can return to the same document", () => {
    fireEvent.click(button(PILOT));
    fireEvent.click(button("Change document"));
    fireEvent.click(button(PILOT));
    expect(preview().getAllByText("Pilot Agreement").length).toBeGreaterThan(0);
  });

  it("can't be done while a reply is pending", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    say("Hi");
    expect(button(NDA).disabled).toBe(true);
  });
});

describe("drafting", () => {
  beforeEach(() => fireEvent.click(button(NDA)));

  it("sends the conversation and draft, and applies the answer", async () => {
    answerWith("Who signs for Acme?", { party1: { company: "Acme" } });
    say("We are Acme");
    expect(input().value).toBe("");
    await screen.findByText("Who signs for Acme?");

    const body = sentBody(0);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/chat");
    expect(body.messages.at(-1)).toEqual({ role: "user", content: "We are Acme" });
    expect(body.draft.document).toBe("mutual-nda");
    expect(body.draft.errors).toContain("Party 1 company is required.");
    expect(body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(preview().getByText("Acme")).toBeTruthy();
    expect(screen.getByText("Still needed (9)")).toBeTruthy();
  });

  it("allows downloading once everything is valid and no reply is pending", async () => {
    const fields = { governingLaw: "England", jurisdiction: "New Castle, DE" };
    answerWith("First", { fields, party1: PARTY, party2: PARTY });
    say("Everything");
    await screen.findByText("Governing Law must be a US state.");
    expect(downloadButton().disabled).toBe(true);

    answerWith("Second", { fields: { governingLaw: "Delaware" } });
    say("Delaware then");
    await screen.findByText(/Everything needed is filled in/);
    fireEvent.click(downloadButton());
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledOnce());
    await waitFor(() => expect(downloadButton().disabled).toBe(false));

    fetchMock.mockReturnValue(new Promise(() => {}));
    say("Change the purpose");
    expect(downloadButton().disabled).toBe(true);
  });

  it("can continue after a reply that is too long to send back", async () => {
    answerWith("a".repeat(10_001));
    say("Explain everything");
    await screen.findByText(/^a+$/);
    answerWith("Second");
    say("Thanks");
    await screen.findByText("Second");
    expect(sentBody(1).messages.at(-2).content).toHaveLength(10_000);
  });

  it("offers to retry a failed message without repeating it", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 502 }));
    say("We are Acme");
    const retry = await screen.findByRole("button", { name: "Try again" });
    answerWith("Hello Acme");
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
