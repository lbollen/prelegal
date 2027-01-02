import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { MndaCreatorLoader } from "@/components/MndaCreatorLoader";
import { parseStandardTerms } from "@/lib/mnda/standardTerms";

export const metadata: Metadata = {
  title: "Mutual NDA creator",
  description: "Create and download a Mutual Non-Disclosure Agreement.",
};

// Read at build time, when this page is prerendered.
const TEMPLATE_PATH = path.join(process.cwd(), "..", "templates", "Mutual-NDA.md");

export default async function NdaPage() {
  const standardTerms = parseStandardTerms(await readFile(TEMPLATE_PATH, "utf8"));
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8">
      <h1 className="text-3xl font-bold text-brand-navy">Mutual NDA creator</h1>
      <p className="mt-2 mb-8 max-w-2xl text-brand-gray">
        Chat with the AI assistant to fill in the agreement, review it, then download it as a PDF to
        sign. Your messages and the agreement&apos;s details are sent to external AI providers. Prelegal
        doesn&apos;t save them: refreshing the page starts over. This tool does not provide legal advice.
      </p>
      <MndaCreatorLoader standardTerms={standardTerms} />
    </main>
  );
}
