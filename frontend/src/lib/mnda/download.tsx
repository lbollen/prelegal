import type { MndaDocument } from "./document";

/** Generates the PDF in the browser and saves it; nothing is sent to a server. */
export async function downloadMndaPdf(mnda: MndaDocument, fileName: string): Promise<void> {
  // Loaded on demand to keep the large PDF library out of the initial page load.
  const [{ pdf }, { MndaPdf, registerPdfFonts }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/MndaPdf"),
  ]);
  registerPdfFonts("/fonts");
  const blob = await pdf(<MndaPdf mnda={mnda} />).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoking immediately can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
