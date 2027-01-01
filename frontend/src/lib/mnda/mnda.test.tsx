import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { breakLongWord, MndaPdf, registerPdfFonts } from "@/components/MndaPdf";
import { buildMndaDocument, formatDate, mndaFileName, STANDARD_TERMS_VERSION } from "./document";
import { createDefaultForm, validateForm, type MndaForm } from "./form";
import { parseInline, parseStandardTerms, type Inline } from "./standardTerms";

const template = (name: string) =>
  readFileSync(path.join(__dirname, "../../../../templates", name), "utf8");
const termsMarkdown = template("Mutual-NDA.md");
const terms = parseStandardTerms(termsMarkdown);
const text = (content: Inline[]) => content.map((run) => run.text).join("");

function completeForm(changes: Partial<MndaForm> = {}): MndaForm {
  const party = {
    company: "Acme, Inc.",
    signatoryName: "Łucja Müller",
    signatoryTitle: "CEO",
    noticeAddress: "1 Main St\nDover, DE",
  };
  return {
    ...createDefaultForm(new Date(2027, 0, 5)),
    governingLaw: "Delaware",
    jurisdiction: "New Castle, DE",
    party1: party,
    party2: { ...party, company: "Globex" },
    ...changes,
  };
}

describe("parseStandardTerms", () => {
  it("keeps every word of the template", () => {
    const parsed = [
      `# ${terms.title}`,
      ...terms.clauses.map((clause) => `${clause.number}. ${text(clause.content)}`),
      text(terms.attribution),
    ].join("\n\n");
    const stripped = termsMarkdown
      .replace(/<\/?span[^>]*>|\*\*/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
    expect(terms.clauses).toHaveLength(11);
    expect(parsed).toBe(stripped.trim());
  });

  it("rejects an unexpected format rather than dropping text", () => {
    expect(() => parseStandardTerms("# T\n\n1. One\n\nstray\n\nfooter")).toThrow(/clause 2/);
    expect(() => parseStandardTerms("no heading")).toThrow();
  });

  it("parses inline markup", () => {
    expect(parseInline('a **b** <span class="coverpage_link">c</span> [d](https://e)')).toEqual([
      { text: "a " },
      { text: "b", style: "bold" },
      { text: " " },
      { text: "c", style: "term" },
      { text: " " },
      { text: "d", href: "https://e" },
    ]);
  });
});

describe("buildMndaDocument", () => {
  it("cites the version of the attached Standard Terms", () => {
    expect(text(terms.attribution)).toContain(`Version ${STANDARD_TERMS_VERSION}`);
    expect(text(buildMndaDocument(completeForm(), terms).intro)).toContain(`Version ${STANDARD_TERMS_VERSION}`);
  });

  it("matches the cover page template wording", () => {
    const plain = template("Mutual-NDA-coverpage.md")
      .replace(/\*\*|<\/?label>/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replaceAll("1.0", STANDARD_TERMS_VERSION)
      .toLowerCase();
    const mnda = buildMndaDocument(completeForm(), terms);
    const wording = [
      mnda.title,
      mnda.introTitle,
      text(mnda.intro),
      mnda.signingStatement,
      text(mnda.attribution),
      ...mnda.sections.flatMap((section) => [section.title, section.hint ?? ""]),
      ...mnda.sections.flatMap((section) => section.choices ?? []).map((choice) => choice.content.at(-1)!.text),
      ...mnda.signatureRows.flatMap((row) => [row.label, row.hint ?? ""]),
    ];
    for (const phrase of wording) expect(plain).toContain(phrase.toLowerCase());
  });

  it("fills in values and selects the chosen terms", () => {
    const mnda = buildMndaDocument(
      completeForm({ mndaTermYears: "3", confidentialityTerm: "perpetual" }),
      terms,
    );
    const section = (title: string) => mnda.sections.find((candidate) => candidate.title === title)!;
    expect(text(section("Effective Date").paragraphs![0])).toBe("January 5, 2027");
    expect(text(section("MNDA Term").choices![0].content)).toBe("Expires 3 years from Effective Date.");
    expect(section("MNDA Term").choices!.map((choice) => choice.checked)).toEqual([true, false]);
    expect(section("Term of Confidentiality").choices!.map((choice) => choice.checked)).toEqual([false, true]);
  });

  it("marks missing values as placeholders", () => {
    const mnda = buildMndaDocument(createDefaultForm(new Date()), terms);
    expect(mnda.signatureRows[1].party1).toEqual({ text: "[Print Name]", style: "placeholder" });
  });

  it("formats dates and file names", () => {
    expect(formatDate("2028-02-29")).toBe("February 29, 2028");
    expect(formatDate("")).toBe("");
    expect(mndaFileName(completeForm())).toBe("Mutual-NDA-Acme-Inc-Globex.pdf");
  });
});

describe("validateForm", () => {
  it("accepts a complete form and lists what a new one is missing", () => {
    expect(validateForm(completeForm())).toEqual({});
    expect(Object.keys(validateForm(createDefaultForm(new Date())))).toHaveLength(10);
  });

  it.each(["", "0", "1.5", "-1", "100"])("rejects a term of %j years only when it applies", (years) => {
    expect(validateForm(completeForm({ mndaTermYears: years }))).toHaveProperty("mndaTermYears");
    expect(validateForm(completeForm({ mndaTermYears: years, mndaTerm: "untilTerminated" }))).toEqual({});
  });

  it("rejects text the PDF font can't render", () => {
    expect(validateForm(completeForm({ purpose: "合作" }))).toHaveProperty("purpose");
    expect(validateForm(completeForm({ modifications: "ok 🎉" }))).toHaveProperty("modifications");
    expect(validateForm(completeForm({ purpose: "Ωμέγα & Завод – “R&D” §5 ™" }))).toEqual({});
  });
});

it("renders a PDF", async () => {
  registerPdfFonts(path.join(__dirname, "../../../public/fonts"));
  const buffer = await renderToBuffer(<MndaPdf mnda={buildMndaDocument(completeForm(), terms)} />);
  expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
}, 20_000);

it("wraps long words without altering them", () => {
  const email = "legal-notices-and-contracts.department@subsidiary.globex-international.example.com";
  const parts = breakLongWord(email) as { string: string; hyphen: null }[];
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.map((part) => part.string).join("")).toBe(email);
  expect(parts.every((part) => part.hyphen === null)).toBe(true);
  expect(breakLongWord("Confidential")).toEqual(["Confidential"]);
});
