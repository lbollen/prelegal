"use client";

import { useState } from "react";
import {
  applyUpdates,
  ChatError,
  createGreeting,
  requestReply,
  type ChatMessage,
} from "@/lib/mnda/chat";
import { buildMndaDocument, mndaFileName } from "@/lib/mnda/document";
import { downloadMndaPdf } from "@/lib/mnda/download";
import { createDefaultForm, validateForm } from "@/lib/mnda/form";
import type { StandardTerms } from "@/lib/mnda/standardTerms";
import { ChatPanel } from "./ChatPanel";
import { PrimaryButton } from "./fields";
import { MndaPreview } from "./MndaPreview";

type DownloadStatus = "idle" | "generating" | "failed";

export function MndaCreator({ standardTerms }: { standardTerms: StandardTerms }) {
  const [form, setForm] = useState(() => createDefaultForm(new Date()));
  const [messages, setMessages] = useState(() => [createGreeting(form)]);
  const [isPending, setIsPending] = useState(false);
  const [chatError, setChatError] = useState<string>();
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus>("idle");

  const errors = Object.values(validateForm(form));
  const mnda = buildMndaDocument(form, standardTerms);

  /** Asks the AI to answer a conversation that ends with a message from the user. */
  async function answer(conversation: ChatMessage[]) {
    setMessages(conversation);
    setChatError(undefined);
    setIsPending(true);
    try {
      const { reply, updates } = await requestReply(conversation, form, errors);
      setForm(applyUpdates(form, updates));
      setMessages([...conversation, { role: "assistant", content: reply }]);
    } catch (error) {
      if (!(error instanceof ChatError)) throw error;
      setChatError(error.message);
    } finally {
      setIsPending(false);
    }
  }

  async function handleDownload() {
    setDownloadStatus("generating");
    try {
      await downloadMndaPdf(mnda, mndaFileName(form));
      setDownloadStatus("idle");
    } catch (error) {
      console.error("Failed to generate the MNDA PDF", error);
      setDownloadStatus("failed");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      {/* On large screens the chat fits below the page title, and stays in view beside the agreement. */}
      <div className="flex h-[80vh] min-h-[34rem] flex-col gap-4 lg:sticky lg:top-4 lg:h-[calc(100vh-16rem)]">
        <ChatPanel
          messages={messages}
          isPending={isPending}
          error={chatError}
          onSend={(content) => answer([...messages, { role: "user", content }])}
          onRetry={() => answer(messages)}
        />
        <div className="text-sm">
          <p role="status" className="font-medium text-brand-navy">
            {errors.length > 0
              ? `Still needed (${errors.length})`
              : "Everything is filled in. Review the agreement before downloading, including the purpose, effective date and terms, which started as suggestions."}
          </p>
          {errors.length > 0 && (
            <ul
              aria-label="Still needed"
              tabIndex={0}
              className="mt-1 max-h-24 list-inside list-disc overflow-y-auto"
            >
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <PrimaryButton
            type="button"
            onClick={handleDownload}
            disabled={errors.length > 0 || downloadStatus === "generating"}
          >
            {downloadStatus === "generating" ? "Generating PDF…" : "Download PDF"}
          </PrimaryButton>
          {downloadStatus === "failed" && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              The PDF could not be generated. Please try again.
            </p>
          )}
        </div>
      </div>
      <section aria-label="Agreement preview">
        <MndaPreview mnda={mnda} />
      </section>
    </div>
  );
}
