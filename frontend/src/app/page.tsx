import { readFile } from "node:fs/promises";
import path from "node:path";
import { MndaCreatorLoader } from "@/components/MndaCreatorLoader";
import { parseStandardTerms } from "@/lib/mnda/standardTerms";

// Read at build time, when this page is prerendered.
const TEMPLATE_PATH = path.join(process.cwd(), "..", "templates", "Mutual-NDA.md");

export default async function Home() {
  const standardTerms = parseStandardTerms(await readFile(TEMPLATE_PATH, "utf8"));
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8">
      <h1 className="text-3xl font-bold">Mutual NDA creator</h1>
      <p className="mt-2 mb-8 max-w-2xl text-zinc-700">
        Fill in the details, check the agreement, then download it as a PDF to sign. Your details
        stay in your browser. This tool does not provide legal advice.
      </p>
      <MndaCreatorLoader standardTerms={standardTerms} />
    </main>
  );
}
