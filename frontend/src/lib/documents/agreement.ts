import type { Definition, DocumentType, Field } from "./definition";
import { parseInline, type Inline, type StandardTerms } from "./terms";
import { isRealDate, isValidYears } from "./validate";
import { isApplicable, type PartyDetails, type Values } from "./values";

export interface Choice {
  checked: boolean;
  content: Inline[];
}

export interface CoverPageSection {
  title: string;
  hint?: string;
  paragraphs?: Inline[][];
  choices?: Choice[];
}

export interface SignatureRow {
  label: string;
  hint?: string;
  party1: Inline;
  party2: Inline;
  /** Left empty to be completed by hand when signing. */
  completedOnSigning?: boolean;
}

/** Format-independent agreement, rendered by both the on-screen preview and the PDF. */
export interface Agreement {
  title: string;
  introTitle: string;
  intro: Inline[];
  sections: CoverPageSection[];
  signingStatement: string;
  partyHeadings: [string, string];
  signatureRows: SignatureRow[];
  attribution: Inline[];
  standardTerms: StandardTerms;
}

const EMPTY_TEXT = "None";

const GENERATED_ATTRIBUTION = parseInline(
  "This Cover Page was prepared with Prelegal and is not a Common Paper form. The Standard Terms are by " +
    "[Common Paper](https://commonpaper.com), unmodified and free to use under " +
    "[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).",
);

const placeholder = (text: string): Inline => ({ text: `[${text}]`, placeholder: true });

export function formatDate(isoDate: string): string {
  if (!isRealDate(isoDate)) return "";
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

function formatValue({ type }: Field, value: string): string {
  if (type === "date") return formatDate(value);
  if (type === "years") return isValidYears(value) ? `${Number(value)} ${Number(value) === 1 ? "year" : "years"}` : "";
  return value.trim();
}

/** The value as shown in the agreement, whether or not the field applies. */
export function displayValue(field: Field, definition: Definition, values: Values): Inline[] {
  const value = values.fields[field.key];
  if (field.type === "choice") {
    const option = field.options!.find((candidate) => candidate.value === value);
    return option ? interpolate(option.text, definition, values) : [placeholder(field.label)];
  }
  if (field.optional && !value.trim()) return [{ text: field.emptyText ?? EMPTY_TEXT }];
  const text = formatValue(field, value);
  return [text ? { text } : placeholder(field.placeholder ?? field.label)];
}

function findField(definition: Definition, key: string): Field {
  const field = definition.fields.find((candidate) => candidate.key === key);
  if (!field) throw new Error(`Unknown field: ${key}`);
  return field;
}

/** Fills in references such as {purpose}. The values are never parsed as markup themselves. */
function interpolate(template: string, definition: Definition, values: Values): Inline[] {
  return parseInline(template).flatMap((run) =>
    run.text.split(/(\{\w+\})/).flatMap((text) => {
      if (/^\{\w+\}$/.test(text)) {
        return displayValue(findField(definition, text.slice(1, -1)), definition, values);
      }
      return text ? [{ ...run, text }] : [];
    }),
  );
}

function buildSections(definition: Definition, values: Values): CoverPageSection[] {
  if (!definition.coverPage) {
    return definition.fields.map((field) => ({
      title: field.label,
      paragraphs: [
        isApplicable(definition, field, values.fields) ? displayValue(field, definition, values) : [{ text: EMPTY_TEXT }],
      ],
    }));
  }
  return definition.coverPage.sections.map(({ title, hint, paragraphs, choice }) => ({
    title,
    hint,
    paragraphs: paragraphs?.map((paragraph) => interpolate(paragraph, definition, values)),
    choices:
      choice === undefined
        ? undefined
        : findField(definition, choice).options!.map(({ value, text }) => ({
            checked: values.fields[choice] === value,
            content: interpolate(text, definition, values),
          })),
  }));
}

export function buildAgreement({ name, definition, terms }: DocumentType, values: Values): Agreement {
  const { coverPage, alsoServesAs } = definition;
  const partyRow = (label: string, field: keyof PartyDetails, hint?: string): SignatureRow => {
    const cell = (value: string): Inline => (value.trim() ? { text: value.trim() } : placeholder(label));
    return { label, hint, party1: cell(values.party1[field]), party2: cell(values.party2[field]) };
  };
  const signingRow = (label: string): SignatureRow => ({
    label,
    party1: { text: "" },
    party2: { text: "" },
    completedOnSigning: true,
  });
  const effectiveDate = definition.fields.find(({ key }) => key === "effectiveDate");

  return {
    title: name,
    introTitle: coverPage?.introTitle ?? "Cover Page",
    intro: parseInline(
      coverPage?.intro ??
        `This ${name} consists of this Cover Page and the Common Paper Standard Terms that follow it (“**Standard Terms**”). ` +
          (alsoServesAs ? `This Cover Page is also the ${alsoServesAs} that the Standard Terms refer to. ` : "") +
          "It gives the meaning of the variables in the Standard Terms, and controls over conflicts with them.",
    ),
    sections: buildSections(definition, values),
    signingStatement:
      coverPage?.signingStatement ??
      `By signing this Cover Page, each party agrees to enter into this ${name}` +
        (effectiveDate ? ` as of the ${effectiveDate.label}.` : "."),
    partyHeadings: [definition.parties[0].toUpperCase(), definition.parties[1].toUpperCase()],
    signatureRows: [
      signingRow("Signature"),
      partyRow("Print Name", "signatoryName"),
      partyRow("Title", "signatoryTitle"),
      partyRow("Company", "company"),
      partyRow("Notice Address", "noticeAddress", "Use either email or postal address"),
      signingRow("Date"),
    ],
    attribution: coverPage ? parseInline(coverPage.attribution) : GENERATED_ATTRIBUTION,
    standardTerms: terms,
  };
}

/** e.g. `Pilot-Agreement-Acme-Inc-Globex.pdf` */
export function agreementFileName(name: string, { party1, party2 }: Values): string {
  const slug = (value: string) =>
    value.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  return [name, party1.company, party2.company].map(slug).filter(Boolean).join("-") + ".pdf";
}
