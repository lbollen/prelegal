import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import * as fontkit from "fontkit";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { AgreementPdf, breakLongWord, registerPdfFonts } from "@/components/AgreementPdf";
import { agreementFileName, buildAgreement, formatDate } from "./agreement";
import { createGreeting } from "./chat";
import { FONT_COVERAGE } from "./fontCoverage";
import { loadDocumentTypes } from "./load";
import { parseInline, parseStandardTerms, type Inline } from "./terms";
import { validate } from "./validate";
import { applyUpdates, carryOver, createValues, type PartyDetails, type Values } from "./values";

const ROOT = path.join(__dirname, "../../../..");
const template = (name: string) => readFileSync(path.join(ROOT, "templates", name), "utf8");
const documentTypes = loadDocumentTypes(ROOT);
const findType = (id: string) => documentTypes.find((type) => type.id === id)!;
const nda = findType("mutual-nda");
const text = (content: Inline[]) => content.map((run) => run.text).join("");
const TODAY = new Date(2027, 0, 5);

const party: PartyDetails = {
  company: "Acme, Inc.",
  signatoryName: "Łucja Müller",
  signatoryTitle: "CEO",
  noticeAddress: "1 Main St\nDover, DE",
};

/** Values in which every field is filled in, unless overridden. */
function completeValues(id: string, fields: Values["fields"] = {}): Values {
  const { definition } = findType(id);
  const filled = definition.fields.map((field) => {
    const value = { date: "2027-02-01", usState: "Delaware", years: "1", choice: field.default! };
    const type = field.type ?? "text";
    return [field.key, type === "text" ? `Value of ${field.label}` : value[type]];
  });
  return {
    fields: { ...Object.fromEntries(filled), ...fields },
    party1: party,
    party2: { ...party, company: "Globex" },
  };
}

const validateNda = (fields: Values["fields"]) => validate(nda.definition, completeValues("mutual-nda", fields));

describe("document types", () => {
  it("covers every template in the catalog", () => {
    const catalog = JSON.parse(readFileSync(path.join(ROOT, "catalog.json"), "utf8")) as { filename: string }[];
    const templates = catalog.map(({ filename }) => filename).filter((name) => name !== "Mutual-NDA-coverpage.md");
    expect(documentTypes.map(({ definition }) => definition.template)).toEqual(templates);
    expect(documentTypes).toHaveLength(11);
  });

  describe.each(documentTypes)("$id", ({ id, definition, terms }) => {
    const markdown = template(definition.template);

    it("has a consistent definition", () => {
      const keys = definition.fields.map((field) => field.key);
      const references = [
        ...definition.fields.flatMap(({ when }) => (when ? [when.field] : [])),
        ...(definition.requireOneOf?.fields ?? []),
        ...JSON.stringify(definition).matchAll(/\{(\w+)\}/g).map((match) => match[1]),
      ];
      expect(new Set(keys).size).toBe(keys.length);
      expect(new Set(definition.fields.map((field) => field.label)).size).toBe(keys.length);
      for (const reference of references) expect(keys).toContain(reference);
      for (const { type, options, default: value } of definition.fields) {
        if (type === "choice") expect(options!.map((option) => option.value)).toContain(value);
      }
    });

    it("has a field or party for everything the standard terms refer to", () => {
      const names = [
        "Notice Address",
        ...definition.parties,
        ...definition.fields.flatMap(({ label, aliases = [] }) => [label, ...aliases]),
      ];
      const references = [...markdown.matchAll(/<span class="\w+_link"[^>]*>([^<]+)</g)].map((match) => match[1]);
      expect(references.length).toBeGreaterThan(0);
      for (const reference of references) expect(names).toContain(reference.replace(/['’]s?$/, ""));
      for (const alias of definition.fields.flatMap((field) => field.aliases ?? [])) {
        expect(references).toContain(alias);
      }
    });

    it("keeps every word of the standard terms", () => {
      const parsed = [
        `# ${terms.title}`,
        ...terms.clauses.map(({ depth, number, content }) => {
          const marker = depth === 1 ? number.split(".")[1] : number.replace(/[().]/g, "");
          return `${"    ".repeat(depth)}${marker}. ${text(content)}`;
        }),
        ...(terms.attribution ? [text(terms.attribution)] : []),
      ];
      const stripped = markdown
        .replace(/<\/?span[^>]*>|\*\*/g, "")
        .replace(/<(https?:[^>]+)>/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      const normalize = (line: string) => line.trimEnd().replace(/(\S) +/g, "$1 ");
      expect(parsed.map(normalize)).toEqual(stripped.split("\n").filter((line) => line.trim()).map(normalize));
    });

    it("needs its required values, and only those", () => {
      const { definition } = findType(id);
      expect(validate(definition, completeValues(id))).toEqual([]);

      const withoutOptional = completeValues(id);
      for (const field of definition.fields) {
        if (field.optional && !definition.requireOneOf?.fields.includes(field.key)) withoutOptional.fields[field.key] = "";
      }
      expect(validate(definition, withoutOptional)).toEqual([]);

      const errors = validate(definition, createValues(definition, TODAY));
      expect(new Set(errors).size).toBe(errors.length);
      expect(errors.length).toBeGreaterThan(8);
      expect(errors.length, "the limit of the API").toBeLessThanOrEqual(60);
    });
  });
});

describe("parseStandardTerms", () => {
  it("numbers clauses the way cross-references do", () => {
    const { clauses } = findType("dpa").terms;
    expect(clauses.filter(({ number }) => number === "3.2")).toHaveLength(1);
    const start = clauses.findIndex(({ number }) => number === "3.2");
    const numbers = clauses.slice(start).map(({ number }) => number);
    expect(numbers.indexOf("(c)")).toBeLessThan(numbers.indexOf("(vii)"));
    expect(numbers.indexOf("(vii)")).toBeLessThan(numbers.indexOf("3.3"));
  });

  it.each([
    ["a missing title", "1. One"],
    ["a skipped number", "# T\n1. One\n3. Three"],
    ["a skipped level", "# T\n1. One\n        a. Deep"],
    ["odd indentation", "# T\n1. One\n  1. Two\n2. Three"],
    ["text that isn't a clause", "# T\n1. One\nstray\n2. Two"],
  ])("rejects %s rather than dropping text", (_, markdown) => {
    expect(() => parseStandardTerms(markdown)).toThrow();
  });

  it("parses nested inline markup", () => {
    const markdown =
      '<span class="header_3" id="1.1">A.</span> **b <span class="coverpage_link" id="x">c</span>** ' +
      '<span id="y"></span><span id="z">**"D"**</span> [e](https://e) <https://f>';
    expect(parseInline(markdown)).toEqual([
      { text: "A.", bold: true },
      { text: " " },
      { text: "b ", bold: true },
      { text: "c", bold: true, term: true },
      { text: " " },
      { text: '"D"', bold: true },
      { text: " " },
      { text: "e", href: "https://e" },
      { text: " " },
      { text: "https://f", href: "https://f" },
    ]);
  });

  it.each(["**a", "<span>a", "a</span>", "<b>a</b>"])("rejects the markup %s", (markdown) => {
    expect(() => parseInline(markdown)).toThrow();
  });
});

describe("the Mutual NDA", () => {
  const agreement = buildAgreement(nda, completeValues("mutual-nda", { mndaTermYears: "3", confidentialityTerm: "perpetual" }));
  const section = (title: string) => agreement.sections.find((candidate) => candidate.title === title)!;

  it("cites the version of the attached Standard Terms", () => {
    expect(text(nda.terms.attribution!)).toContain("Version 1.1");
    expect(text(agreement.intro)).toContain("Version 1.1");
  });

  it("matches the official cover page wording", () => {
    // The official cover page cites Version 1.0, but the attached Standard Terms are Version 1.1.
    const plain = template("Mutual-NDA-coverpage.md")
      .replace(/\*\*|<\/?label>/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replaceAll("1.0", "1.1")
      .toLowerCase();
    const wording = [
      agreement.title,
      agreement.introTitle,
      text(agreement.intro),
      agreement.signingStatement,
      text(agreement.attribution),
      ...agreement.sections.flatMap(({ title, hint }) => [title, hint ?? ""]),
      ...agreement.sections.flatMap(({ choices }) => choices ?? []).map(({ content }) => content.at(-1)!.text),
      ...agreement.signatureRows.flatMap((row) => [row.label, row.hint ?? ""]),
    ];
    for (const phrase of wording) expect(plain).toContain(phrase.toLowerCase());
  });

  it("fills in values and selects the chosen terms", () => {
    expect(text(section("Effective Date").paragraphs![0])).toBe("February 1, 2027");
    expect(text(section("MNDA Term").choices![0].content)).toBe("Expires 3 years from Effective Date.");
    expect(section("MNDA Term").choices!.map((choice) => choice.checked)).toEqual([true, false]);
    expect(section("Term of Confidentiality").choices!.map((choice) => choice.checked)).toEqual([false, true]);
    expect(agreement.partyHeadings).toEqual(["PARTY 1", "PARTY 2"]);
  });

  it("marks missing values as placeholders", () => {
    const empty = buildAgreement(nda, createValues(nda.definition, TODAY));
    expect(empty.signatureRows[1].party1).toEqual({ text: "[Print Name]", placeholder: true });
    expect(JSON.stringify(empty.sections)).toContain("[State]");
  });
});

describe("generated cover pages", () => {
  const paragraph = (id: string, values: Values, title: string) =>
    buildAgreement(findType(id), values).sections.find((section) => section.title === title)!.paragraphs![0];

  it("lists every value under the name the standard terms use", () => {
    const values = completeValues("csa");
    const agreement = buildAgreement(findType("csa"), values);
    expect(agreement.sections.map((section) => section.title)).toContain("General Cap Amount");
    expect(text(paragraph("csa", values, "Governing Law"))).toBe("Value of Governing Law");
    expect(agreement.partyHeadings).toEqual(["PROVIDER", "CUSTOMER"]);
    expect(text(agreement.intro)).toContain("also the Order Form and Key Terms");
    expect(text(agreement.attribution)).toContain("not a Common Paper form");
  });

  it("says None for what is optional or doesn't apply, and never leaves a gap", () => {
    const values = completeValues("sla", { targetUptime: "", scheduledDowntime: "" });
    expect(text(paragraph("sla", values, "Scheduled Downtime"))).toBe("None");
    expect(text(paragraph("sla", values, "Uptime Credit")), "a leftover value").toBe("None");
    expect(paragraph("sla", completeValues("sla", { uptimeCredit: "" }), "Uptime Credit")).toEqual([
      { text: "[Uptime Credit]", placeholder: true },
    ]);
  });

  it("never treats what the user wrote as markup", () => {
    const fees = "**$5** {product} <span>[x](https://x)";
    expect(paragraph("csa", completeValues("csa", { fees }), "Fees")).toEqual([{ text: fees }]);
  });

  it("formats dates and file names", () => {
    expect(formatDate("2028-02-29")).toBe("February 29, 2028");
    expect(formatDate("2027-02-30")).toBe("");
    expect(agreementFileName("Pilot Agreement", completeValues("pilot"))).toBe("Pilot-Agreement-Acme-Inc-Globex.pdf");
  });
});

describe("validate", () => {
  it.each(["", "0", "1.5", "-1", "100"])("rejects a term of %j years only when it applies", (mndaTermYears) => {
    expect(validateNda({ mndaTermYears })).toHaveLength(1);
    expect(validateNda({ mndaTermYears, mndaTerm: "untilTerminated" })).toEqual([]);
  });

  it.each(["≥", "→", "✓", "☐", "，", "合", "🎉"])("rejects %s, which the PDF font lacks", (symbol) => {
    expect(validateNda({ purpose: `a ${symbol} b` })[0]).toContain(symbol);
    expect(validateNda({ modifications: symbol })).toHaveLength(1);
  });

  it("accepts other scripts and symbols that the PDF font has", () => {
    expect(validateNda({ purpose: "Ωμέγα & Завод – “R&D” §5 ™" })).toEqual([]);
  });

  it.each(["", "20270-01-05", "0027-01-05", "1999-12-31", "2100-01-01", "2027-13-01", "2027-02-30"])(
    "rejects the date %j",
    (effectiveDate) => {
      expect(validateNda({ effectiveDate })).toHaveLength(1);
    },
  );

  it.each(["DE", "delaware", "England"])("rejects %s, which is not the name of a US state", (governingLaw) => {
    expect(validateNda({ governingLaw })).toEqual(["Governing Law must be a US state."]);
  });

  it("limits party details to what fits in the signature block", () => {
    const errorsFor = (changes: Partial<PartyDetails>) =>
      validate(nda.definition, { ...completeValues("mutual-nda"), party1: { ...party, ...changes } });
    expect(errorsFor({ company: "a".repeat(121) })).toHaveLength(1);
    expect(errorsFor({ noticeAddress: "a".repeat(201) })).toHaveLength(1);
    expect(errorsFor({ noticeAddress: "a\n".repeat(7) })).toHaveLength(1);
    expect(errorsFor({ noticeAddress: "a\nb\nc\nd\ne\nf" })).toEqual([]);
  });

  it("requires a value only when the one it depends on is given", () => {
    const { definition } = findType("psa");
    const errors = (fields: Values["fields"]) => validate(definition, completeValues("psa", fields));
    expect(errors({ increasedCapAmount: "" })).toEqual(["Increased Cap Amount is required."]);
    expect(errors({ increasedCapAmount: "", increasedClaims: "" })).toEqual([]);
  });

  it("ignores a value whose condition depends on something that no longer applies", () => {
    const fields = { deliverables: "", rejectionPeriod: "10 business days", resubmissionPeriod: "" };
    expect(validate(findType("psa").definition, completeValues("psa", fields))).toEqual([]);
    const { sections } = buildAgreement(findType("psa"), completeValues("psa", { ...fields, resubmissionPeriod: "5 days" }));
    const section = sections.find(({ title }) => title === "Resubmission Period")!;
    expect(text(section.paragraphs![0])).toBe("None");
  });

  it("requires at least one target in an SLA", () => {
    const { definition } = findType("sla");
    const errors = (fields: Values["fields"]) => validate(definition, completeValues("sla", fields));
    expect(errors({ targetUptime: "" })).toEqual([]);
    expect(errors({ targetUptime: "", targetResponseTime: "" })).toEqual([definition.requireOneOf!.message]);
  });
});

describe("values", () => {
  const noUpdates = { fields: {}, party1: {}, party2: {} };
  const updateNda = (from: Values["fields"], fields: Values["fields"]) =>
    applyUpdates(nda.definition, completeValues("mutual-nda", from), { ...noUpdates, fields }).fields;

  it("applies changes, keeping what isn't mentioned", () => {
    const updated = applyUpdates(nda.definition, completeValues("mutual-nda"), {
      fields: { modifications: "" },
      party1: { signatoryName: "Grace" },
      party2: {},
    });
    expect(updated.fields).toMatchObject({ modifications: "", governingLaw: "Delaware" });
    expect(updated.party1).toEqual({ ...party, signatoryName: "Grace" });
  });

  it("switches to a fixed term when only a number of years is given", () => {
    const openEnded = { mndaTerm: "untilTerminated" };
    expect(updateNda(openEnded, { mndaTermYears: "3" })).toMatchObject({ mndaTerm: "fixed", mndaTermYears: "3" });
    expect(updateNda(openEnded, { mndaTermYears: "1" }), "unchanged years").toMatchObject(openEnded);
  });

  it("keeps the unused number of years when a term becomes open-ended", () => {
    const updated = updateNda({ mndaTermYears: "2" }, { mndaTerm: "untilTerminated", mndaTermYears: "" });
    expect(updated).toMatchObject({ mndaTerm: "untilTerminated", mndaTermYears: "2" });
  });

  it.each(["None", "none.", "N/A", "Not applicable"])("treats %j as no value, but only for optional fields", (none) => {
    const { definition } = findType("sla");
    const fields = { targetResponseTime: none, responseTimeCredit: "", supportChannel: "", agreement: none };
    const updated = applyUpdates(definition, completeValues("sla"), { ...noUpdates, fields });
    expect(updated.fields).toMatchObject({ targetResponseTime: "", agreement: none });
    expect(validate(definition, updated)).toEqual([]);
  });

  it("carries over only what means the same in both documents", () => {
    const csa = findType("csa");
    const from = completeValues("csa", { governingLaw: "Texas", product: "" });
    from.party2 = { ...from.party2, signatoryName: "" };
    const to = createValues(findType("psa").definition, TODAY);
    const carried = carryOver(csa.definition, from, to, TODAY);
    expect(carried.party1).toEqual(party);
    expect(carried.party2).toMatchObject({ company: "Globex", signatoryName: "" });
    expect(carried.fields).toMatchObject({ governingLaw: "Texas", effectiveDate: "2027-02-01", fees: "" });
    expect(Object.keys(carried.fields)).toEqual(Object.keys(to.fields));
  });

  it("never combines the details of two companies when carrying over", () => {
    const saved = completeValues("mutual-nda");
    const initech = { company: "Initech", signatoryName: "", signatoryTitle: "", noticeAddress: "" };
    const from = { ...completeValues("pilot"), party1: saved.party2, party2: initech };
    const carried = carryOver(findType("pilot").definition, from, saved, TODAY);
    expect(carried.party1, "roles were swapped").toEqual(saved.party2);
    expect(carried.party2).toEqual(initech);
    expect(validate(nda.definition, carried)).toContain("Party 2 signatory name is required.");

    const withoutCompanies = { ...from, party1: { ...initech, company: "" }, party2: { ...initech, company: "" } };
    expect(carryOver(findType("pilot").definition, withoutCompanies, saved, TODAY).party2).toEqual(saved.party2);
  });

  it("doesn't replace a date the user chose with a suggestion from another draft", () => {
    const untouched = createValues(nda.definition, TODAY);
    const saved = completeValues("pilot", { effectiveDate: "2027-03-01" });
    const carry = (from: Values) => carryOver(nda.definition, from, saved, TODAY).fields.effectiveDate;
    expect(carry(untouched)).toBe("2027-03-01");
    expect(carry(completeValues("mutual-nda", { effectiveDate: "2027-04-01" }))).toBe("2027-04-01");
  });
});

describe("createGreeting", () => {
  it("names the suggested values and asks who the parties are", () => {
    const { content } = createGreeting(nda, createValues(nda.definition, TODAY));
    expect(content).toContain("• Effective Date: January 5, 2027");
    expect(content).toContain("• MNDA Term: Expires 1 year from Effective Date.");
    expect(content).toContain("which one is yours?");
  });

  it("asks to confirm the roles of companies that were carried over", () => {
    const { content } = createGreeting(findType("baa"), completeValues("baa"));
    expect(content).toContain("• Provider: Acme, Inc.\n• Company: Globex");
  });
});

describe("PDF", () => {
  const fontDirectory = path.join(ROOT, "frontend/public/fonts");
  const withoutSpaces = (value: string) => value.replace(/\s+/g, "");

  /** Renders the document and returns each page's text, without whitespace, checking nothing leaves the page. */
  async function renderPages(id: string, values: Values): Promise<string[]> {
    return (await renderRuns(id, values)).map((runs) => withoutSpaces(runs.map((run) => run.text).join("")));
  }

  async function renderRuns(id: string, values: Values) {
    const type = findType(id);
    expect(validate(type.definition, values)).toEqual([]);
    registerPdfFonts(fontDirectory);
    const buffer = await renderToBuffer(<AgreementPdf agreement={buildAgreement(type, values)} />);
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

  it.each(documentTypes)("contains every value, the full Standard Terms and page numbers: $id", async ({ id, terms }) => {
    const email = "legal-notices-and-contracts.department@subsidiary.globex-international.example.com";
    const values = completeValues(id, { modifications: "Clause 5 is amended.\nSecond line." });
    values.party2 = { ...party, company: "Globex", signatoryName: "Иван Ωμέγα", noticeAddress: email };
    const pages = await renderPages(id, values);
    const body = pages
      .map((page, index) => {
        const pageNumber = `Page${index + 1}of${pages.length}`;
        expect(page).toContain(pageNumber);
        return page.replace(pageNumber, "");
      })
      .join("");

    const { sections } = buildAgreement(findType(id), values);
    const shown = sections.flatMap(({ paragraphs, choices }) => [
      ...(paragraphs ?? []),
      ...(choices ?? []).map((choice) => choice.content),
    ]);
    for (const value of [...shown.map(text), ...Object.values(values.party1), ...Object.values(values.party2)]) {
      expect(body).toContain(withoutSpaces(value));
    }
    for (const clause of terms.clauses) {
      expect(body).toContain(withoutSpaces(`${clause.number}${text(clause.content)}`));
    }
  }, 30_000);

  it("fits the largest allowed signature block on one page", async () => {
    const wide = "W".repeat(120);
    const wideParty = {
      company: wide,
      signatoryName: wide,
      signatoryTitle: wide,
      noticeAddress: ["A", "B", "C", "D", "E"].join("\n") + "\n" + "W".repeat(190),
    };
    const pages = await renderRuns("mutual-nda", {
      ...completeValues("mutual-nda"),
      party1: wideParty,
      party2: wideParty,
    });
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
    const body = (await renderPages("mutual-nda", completeValues("mutual-nda", { modifications: lines.join("\n") }))).join("");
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
