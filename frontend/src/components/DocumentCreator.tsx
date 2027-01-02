"use client";

import { useState } from "react";
import { agreementFileName, buildAgreement } from "@/lib/documents/agreement";
import {
  ChatError,
  createGreeting,
  requestReply,
  WELCOME,
  type ChatMessage,
} from "@/lib/documents/chat";
import type { DocumentType } from "@/lib/documents/definition";
import { downloadPdf } from "@/lib/documents/download";
import { validate } from "@/lib/documents/validate";
import { applyUpdates, carryOver, createValues, type Values } from "@/lib/documents/values";
import { AgreementPreview } from "./AgreementPreview";
import { ChatPanel } from "./ChatPanel";
import { DocumentPicker } from "./DocumentPicker";
import { PrimaryButton } from "./fields";

type DownloadStatus = "idle" | "generating" | "failed";

/** A document type with what has been filled in for it. */
interface ActiveDraft {
  type: DocumentType;
  values: Values;
}

const toRequest = ({ type, values }: ActiveDraft) => ({
  document: type.id,
  values,
  errors: validate(type.definition, values),
});

export function DocumentCreator({ documentTypes }: { documentTypes: DocumentType[] }) {
  const [draft, setDraft] = useState<ActiveDraft>();
  // Drafts are kept when switching, so that going back loses nothing.
  const [otherDrafts, setOtherDrafts] = useState<Record<string, Values>>({});
  const [isChoosing, setIsChoosing] = useState(true);
  const [messages, setMessages] = useState([WELCOME]);
  const [isPending, setIsPending] = useState(false);
  const [chatError, setChatError] = useState<string>();
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus>("idle");

  const current = isChoosing ? undefined : draft;

  function openDraft(type: DocumentType): ActiveDraft {
    setIsChoosing(false);
    setDownloadStatus("idle");
    if (draft?.type.id === type.id) return draft;
    const today = new Date();
    const saved = otherDrafts[type.id] ?? createValues(type.definition, today);
    const opened = {
      type,
      values: draft ? carryOver(draft.type.definition, draft.values, saved, today) : saved,
    };
    if (draft) setOtherDrafts({ ...otherDrafts, [draft.type.id]: draft.values });
    setDraft(opened);
    return opened;
  }

  function handleSelect(type: DocumentType) {
    const opened = openDraft(type);
    setChatError(undefined);
    setMessages([...messages, createGreeting(type, opened.values)]);
  }

  /** Asks the AI to answer a conversation that ends with a message from the user. */
  async function answer(conversation: ChatMessage[]) {
    setMessages(conversation);
    setChatError(undefined);
    setIsPending(true);
    try {
      let active = current;
      let result = await requestReply(conversation, active ? toRequest(active) : null);
      const chosen = documentTypes.find(({ id }) => id === result.document);
      if (chosen && chosen.id !== active?.type.id) {
        // Ask again now that the AI can fill in this document, as the message may have details for it.
        active = openDraft(chosen);
        result = await requestReply(conversation, toRequest(active));
      }
      if (active && result.updates) {
        setDraft({ ...active, values: applyUpdates(active.type.definition, active.values, result.updates) });
      }
      setMessages([...conversation, { role: "assistant", content: result.reply }]);
    } catch (error) {
      if (!(error instanceof ChatError)) throw error;
      setChatError(error.message);
    } finally {
      setIsPending(false);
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
        {current && (
          <DraftStatus
            draft={current}
            isPending={isPending}
            downloadStatus={downloadStatus}
            onDownloadStatusChange={setDownloadStatus}
            onChangeDocument={() => setIsChoosing(true)}
          />
        )}
      </div>
      {current ? (
        <section aria-label="Agreement preview">
          <AgreementPreview agreement={buildAgreement(current.type, current.values)} />
        </section>
      ) : (
        <section aria-label="Documents">
          <h2 className="mb-4 text-lg font-semibold text-brand-navy">Documents you can draft</h2>
          <DocumentPicker documentTypes={documentTypes} disabled={isPending} onSelect={handleSelect} />
        </section>
      )}
    </div>
  );
}

interface DraftStatusProps {
  draft: ActiveDraft;
  isPending: boolean;
  downloadStatus: DownloadStatus;
  onDownloadStatusChange: (status: DownloadStatus) => void;
  onChangeDocument: () => void;
}

/** What is still needed for the document, and the button to download it. */
function DraftStatus({
  draft: { type, values },
  isPending,
  downloadStatus,
  onDownloadStatusChange,
  onChangeDocument,
}: DraftStatusProps) {
  const errors = validate(type.definition, values);

  async function handleDownload() {
    onDownloadStatusChange("generating");
    try {
      await downloadPdf(buildAgreement(type, values), agreementFileName(type.name, values));
      onDownloadStatusChange("idle");
    } catch (error) {
      console.error("Failed to generate the PDF", error);
      onDownloadStatusChange("failed");
    }
  }

  return (
    <>
      <div className="text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <p role="status" className="font-medium text-brand-navy">
            {errors.length > 0
              ? `Still needed (${errors.length})`
              : "Everything needed is filled in. Review the agreement before downloading, including the suggested values and what says “None”."}
          </p>
          <button
            type="button"
            onClick={onChangeDocument}
            disabled={isPending}
            className="shrink-0 text-brand-blue underline disabled:cursor-not-allowed disabled:opacity-60"
          >
            Change document
          </button>
        </div>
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
          // While a reply is pending, the agreement may be about to change.
          disabled={errors.length > 0 || isPending || downloadStatus === "generating"}
        >
          {downloadStatus === "generating" ? "Generating PDF…" : "Download PDF"}
        </PrimaryButton>
        {downloadStatus === "failed" && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            The PDF could not be generated. Please try again.
          </p>
        )}
      </div>
    </>
  );
}
