import { isValidYears, type MndaForm, type PartyDetails } from "./form";
import { parseInline, type Inline, type StandardTerms } from "./standardTerms";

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

/** Format-independent MNDA, rendered by both the on-screen preview and the PDF. */
export interface MndaDocument {
  title: string;
  introTitle: string;
  intro: Inline[];
  sections: CoverPageSection[];
  signingStatement: string;
  signatureRows: SignatureRow[];
  attribution: Inline[];
  standardTerms: StandardTerms;
}

// The upstream cover page cites Version 1.0, but the Standard Terms we attach
// are Version 1.1, so the cover page must cite 1.1.
export const STANDARD_TERMS_VERSION = "1.1";

const STANDARD_TERMS_URL = `commonpaper.com/standards/mutual-nda/${STANDARD_TERMS_VERSION}`;

const INTRO = parseInline(
  "This Mutual Non-Disclosure Agreement (the “MNDA”) consists of: (1) this Cover Page (“**Cover Page**”) and " +
    `(2) the Common Paper Mutual NDA Standard Terms Version ${STANDARD_TERMS_VERSION} (“**Standard Terms**”) ` +
    `identical to those posted at [${STANDARD_TERMS_URL}](https://${STANDARD_TERMS_URL}). ` +
    "Any modifications of the Standard Terms should be made on the Cover Page, which will control over conflicts with the Standard Terms.",
);

const ATTRIBUTION = parseInline(
  `Common Paper Mutual Non-Disclosure Agreement (Version ${STANDARD_TERMS_VERSION}) free to use under ` +
    "[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).",
);

function valueOr(value: string, placeholder: string): Inline {
  const text = value.trim();
  return text ? { text } : { text: `[${placeholder}]`, style: "placeholder" };
}

export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

function years(value: string): Inline {
  if (!isValidYears(value)) return { text: "[number of years]", style: "placeholder" };
  const count = Number(value);
  return { text: `${count} ${count === 1 ? "year" : "years"}` };
}

export function buildMndaDocument(form: MndaForm, standardTerms: StandardTerms): MndaDocument {
  const partyRow = (
    label: string,
    field: keyof PartyDetails,
    hint?: string,
  ): SignatureRow => ({
    label,
    hint,
    party1: valueOr(form.party1[field], label),
    party2: valueOr(form.party2[field], label),
  });
  const signingRow = (label: string): SignatureRow => ({
    label,
    party1: { text: "" },
    party2: { text: "" },
    completedOnSigning: true,
  });

  return {
    title: "Mutual Non-Disclosure Agreement",
    introTitle: "Using this Mutual Non-Disclosure Agreement",
    intro: INTRO,
    sections: [
      {
        title: "Purpose",
        hint: "How Confidential Information may be used",
        paragraphs: [[valueOr(form.purpose, "Purpose")]],
      },
      {
        title: "Effective Date",
        paragraphs: [[valueOr(formatDate(form.effectiveDate), "Effective Date")]],
      },
      {
        title: "MNDA Term",
        hint: "The length of this MNDA",
        choices: [
          {
            checked: form.mndaTerm === "fixed",
            content: [{ text: "Expires " }, years(form.mndaTermYears), { text: " from Effective Date." }],
          },
          {
            checked: form.mndaTerm === "untilTerminated",
            content: [{ text: "Continues until terminated in accordance with the terms of the MNDA." }],
          },
        ],
      },
      {
        title: "Term of Confidentiality",
        hint: "How long Confidential Information is protected",
        choices: [
          {
            checked: form.confidentialityTerm === "fixed",
            content: [
              years(form.confidentialityTermYears),
              {
                text: " from Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws.",
              },
            ],
          },
          {
            checked: form.confidentialityTerm === "perpetual",
            content: [{ text: "In perpetuity." }],
          },
        ],
      },
      {
        title: "Governing Law & Jurisdiction",
        paragraphs: [
          [{ text: "Governing Law: " }, valueOr(form.governingLaw, "State")],
          [{ text: "Jurisdiction: " }, valueOr(form.jurisdiction, "City or county and state")],
        ],
      },
      {
        title: "MNDA Modifications",
        paragraphs: [[{ text: form.modifications.trim() || "None." }]],
      },
    ],
    signingStatement:
      "By signing this Cover Page, each party agrees to enter into this MNDA as of the Effective Date.",
    signatureRows: [
      signingRow("Signature"),
      partyRow("Print Name", "signatoryName"),
      partyRow("Title", "signatoryTitle"),
      partyRow("Company", "company"),
      partyRow("Notice Address", "noticeAddress", "Use either email or postal address"),
      signingRow("Date"),
    ],
    attribution: ATTRIBUTION,
    standardTerms,
  };
}

/** e.g. `Mutual-NDA-Acme-Inc-Globex.pdf` */
export function mndaFileName(form: MndaForm): string {
  const slug = (value: string) =>
    value.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  return ["Mutual-NDA", slug(form.party1.company), slug(form.party2.company)]
    .filter(Boolean)
    .join("-") + ".pdf";
}
