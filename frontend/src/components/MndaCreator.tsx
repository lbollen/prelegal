"use client";

import { useState } from "react";
import { buildMndaDocument, mndaFileName } from "@/lib/mnda/document";
import { downloadMndaPdf } from "@/lib/mnda/download";
import { createDefaultForm, validateForm } from "@/lib/mnda/form";
import type { StandardTerms } from "@/lib/mnda/standardTerms";
import { PrimaryButton } from "./fields";
import { MndaFormFields } from "./MndaFormFields";
import { MndaPreview } from "./MndaPreview";

type DownloadStatus = "idle" | "generating" | "failed";

export function MndaCreator({ standardTerms }: { standardTerms: StandardTerms }) {
  const [form, setForm] = useState(() => createDefaultForm(new Date()));
  const [status, setStatus] = useState<DownloadStatus>("idle");

  const errors = validateForm(form);
  const errorCount = Object.keys(errors).length;
  const mnda = buildMndaDocument(form, standardTerms);

  async function handleDownload() {
    setStatus("generating");
    try {
      await downloadMndaPdf(mnda, mndaFileName(form));
      setStatus("idle");
    } catch (error) {
      console.error("Failed to generate the MNDA PDF", error);
      setStatus("failed");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div>
        <form onSubmit={(event) => event.preventDefault()}>
          <MndaFormFields
            form={form}
            errors={errors}
            onChange={(changes) => setForm((current) => ({ ...current, ...changes }))}
          />
        </form>
        <div className="sticky bottom-0 mt-6 border-t border-zinc-200 bg-zinc-50 py-4">
          <PrimaryButton
            type="button"
            onClick={handleDownload}
            disabled={errorCount > 0 || status === "generating"}
          >
            {status === "generating" ? "Generating PDF…" : "Download PDF"}
          </PrimaryButton>
          <p role="status" className="mt-2 text-sm text-brand-gray">
            {errorCount > 0 &&
              `${errorCount} ${errorCount === 1 ? "field needs" : "fields need"} attention before you can download.`}
            {errorCount === 0 && status === "failed" && "The PDF could not be generated. Please try again."}
          </p>
        </div>
      </div>
      <section aria-label="Agreement preview">
        <MndaPreview mnda={mnda} />
      </section>
    </div>
  );
}
