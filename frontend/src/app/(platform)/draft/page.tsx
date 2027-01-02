import type { Metadata } from "next";
import { DocumentCreatorLoader } from "@/components/DocumentCreatorLoader";
import { loadDocumentTypes } from "@/lib/documents/load";

export const metadata: Metadata = {
  title: "Draft an agreement",
  description: "Draft and download common legal agreements.",
};

export default function DraftPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8">
      <h1 className="text-3xl font-bold text-brand-navy">Draft an agreement</h1>
      <p className="mt-2 mb-8 max-w-3xl text-brand-gray">
        Chat with the AI assistant to draft an agreement, then download it as a PDF to sign. Have a
        lawyer review it first: this tool does not provide legal advice. Your messages and the
        agreement&apos;s details are sent to external AI providers. Prelegal doesn&apos;t save them:
        refreshing the page starts over.
      </p>
      <DocumentCreatorLoader documentTypes={loadDocumentTypes()} />
    </main>
  );
}
