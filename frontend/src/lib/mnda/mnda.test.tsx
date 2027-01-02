import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import * as fontkit from "fontkit";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { breakLongWord, MndaPdf, registerPdfFonts } from "@/components/MndaPdf";
import { buildMndaDocument, formatDate, mndaFileName, STANDARD_TERMS_VERSION } from "./document";
import { FONT_COVERAGE } from "./fontCoverage";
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
    expect(formatDate("2027-02-30")).toBe("");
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

  it.each(["≥", "→", "✓", "☐", "，"])("rejects %s, which the PDF font lacks", (symbol) => {
    expect(validateForm(completeForm({ purpose: `a ${symbol} b` })).purpose).toContain(symbol);
  });

  it.each(["", "20270-01-05", "0027-01-05", "1999-12-31", "2100-01-01", "2027-13-01", "2027-02-30", "2027-02-29"])(
    "rejects the effective date %j",
    (effectiveDate) => {
      expect(validateForm(completeForm({ effectiveDate }))).toHaveProperty("effectiveDate");
    },
  );

  it.each(["DE", "delaware", "England"])("rejects %s, which is not the name of a US state", (governingLaw) => {
    expect(validateForm(completeForm({ governingLaw }))).toHaveProperty("governingLaw");
  });

  it("gives every error a distinct message that names the field", () => {
    const messages = Object.values(validateForm(createDefaultForm(new Date())));
    expect(new Set(messages).size).toBe(messages.length);
    expect(messages).toContain("Party 2 notice address is required.");
  });

  it("limits party details to what fits in the signature block", () => {
    const { party1 } = completeForm();
    const errorsFor = (changes: Partial<typeof party1>) =>
      validateForm(completeForm({ party1: { ...party1, ...changes } }));
    expect(errorsFor({ company: "a".repeat(121) })).toHaveProperty(["party1.company"]);
    expect(errorsFor({ noticeAddress: "a".repeat(201) })).toHaveProperty(["party1.noticeAddress"]);
    expect(errorsFor({ noticeAddress: "a\n".repeat(7) })).toHaveProperty(["party1.noticeAddress"]);
    expect(errorsFor({ noticeAddress: "a\nb\nc\nd\ne\nf" })).toEqual({});
  });

  it("rejects text the PDF font can't render", () => {
    expect(validateForm(completeForm({ purpose: "合作" }))).toHaveProperty("purpose");
    expect(validateForm(completeForm({ modifications: "ok 🎉" }))).toHaveProperty("modifications");
    expect(validateForm(completeForm({ purpose: "Ωμέγα & Завод – “R&D” §5 ™" }))).toEqual({});
  });
});

describe("PDF", () => {
  const fontDirectory = path.join(__dirname, "../../../public/fonts");
  const withoutSpaces = (value: string) => value.replace(/\s+/g, "");

  /** Renders the form and returns each page's text, without whitespace, checking nothing leaves the page. */
  async function renderPages(form: MndaForm): Promise<string[]> {
    return (await renderRuns(form)).map((runs) => withoutSpaces(runs.map((run) => run.text).join("")));
  }

  async function renderRuns(form: MndaForm) {
    expect(validateForm(form)).toEqual({});
    registerPdfFonts(fontDirectory);
    const buffer = await renderToBuffer(<MndaPdf mnda={buildMndaDocument(form, terms)} />);
    const pdf = await getDocument({ data: new Uint8Array(buffer) }).promise;
    const pages: { text: string; left: number; right: number }[][] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      const runs = items.filter((item) => "str" in item);
      for (const run of runs.filter((item) => item.str.trim())) {
        const [x, y] = run.transform.slice(4);
        expect(x >= 0 && x + run.width <= width && y >= 0 && y <= height, run.str).toBe(true);
      }
      pages.push(
        runs.map((run) => ({
          text: run.str,
          left: run.transform[4],
          right: run.transform[4] + run.width,
        })),
      );
    }
    return pages;
  }

  it("contains every value, the full Standard Terms and page numbers", async () => {
    const email = "legal-notices-and-contracts.department@subsidiary.globex-international.example.com";
    const form = completeForm({ modifications: "Clause 5 is amended.\nSecond line." });
    form.party2 = { ...form.party2, signatoryName: "Иван Ωμέγα", noticeAddress: email };
    const pages = await renderPages(form);
    const body = pages
      .map((page, index) => {
        const pageNumber = `Page${index + 1}of${pages.length}`;
        expect(page).toContain(pageNumber);
        return page.replace(pageNumber, "");
      })
      .join("");

    const values = [
      form.purpose, "January 5, 2027", "Delaware", "New Castle, DE", form.modifications,
      ...Object.values(form.party1), ...Object.values(form.party2),
    ];
    for (const value of values) expect(body).toContain(withoutSpaces(value));
    for (const clause of terms.clauses) {
      expect(body).toContain(withoutSpaces(`${clause.number}.${text(clause.content)}`));
    }
  }, 20_000);

  it("fits the largest allowed signature block on one page", async () => {
    const wide = "W".repeat(120);
    const party = {
      company: wide,
      signatoryName: wide,
      signatoryTitle: wide,
      noticeAddress: ["A", "B", "C", "D", "E"].join("\n") + "\n" + "W".repeat(190),
    };
    const pages = await renderRuns(completeForm({ party1: party, party2: party }));
    const signaturePage = pages.find((runs) => runs.some((run) => run.text === "PARTY 2"))!;
    const column2 = signaturePage.find((run) => run.text === "PARTY 2")!.left;
    const details = signaturePage.filter((run) => /^W+$/.test(run.text));

    expect(details.map((run) => run.text).join("")).toHaveLength(2 * (3 * 120 + 190));
    for (const run of details) {
      expect(run.right <= column2 || run.left >= column2 - 1, "text crosses into the next column").toBe(true);
    }
  }, 20_000);

  it("continues long modifications onto further pages", async () => {
    const lines = Array.from({ length: 150 }, (_, index) => `Change ${index} end`);
    const body = (await renderPages(completeForm({ modifications: lines.join("\n") }))).join("");
    for (const line of lines) expect(body).toContain(withoutSpaces(line));
  }, 20_000);

  it.each(["Regular", "Bold"])("has up-to-date character coverage for the %s font", (weight) => {
    const font = fontkit.create(readFileSync(path.join(fontDirectory, `NotoSerif-${weight}.ttf`))) as fontkit.Font;
    const covered = FONT_COVERAGE.flatMap(([start, end]) =>
      Array.from({ length: end - start + 1 }, (_, offset) => start + offset),
    );
    expect(covered).toEqual([...font.characterSet].sort((a, b) => a - b));
  });
});

it("wraps long words without altering them", () => {
  const email = "legal-notices-and-contracts.department@subsidiary.globex-international.example.com";
  const parts = breakLongWord(email) as { string: string; hyphen: null }[];
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.map((part) => part.string).join("")).toBe(email);
  expect(parts.every((part) => part.hyphen === null)).toBe(true);
  expect(breakLongWord("Confidential")).toEqual(["Confidential"]);
});
