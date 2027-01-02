import { FONT_COVERAGE } from "./fontCoverage";
import { US_STATES } from "./usStates";

export interface PartyDetails {
  company: string;
  signatoryName: string;
  signatoryTitle: string;
  noticeAddress: string;
}

export interface MndaForm {
  purpose: string;
  /** ISO calendar date: YYYY-MM-DD. */
  effectiveDate: string;
  mndaTerm: "fixed" | "untilTerminated";
  mndaTermYears: string;
  confidentialityTerm: "fixed" | "perpetual";
  confidentialityTermYears: string;
  governingLaw: string;
  jurisdiction: string;
  modifications: string;
  party1: PartyDetails;
  party2: PartyDetails;
}

export type PartyKey = "party1" | "party2";
export type PartyField = `${PartyKey}.${keyof PartyDetails}`;
export type FieldPath = Exclude<keyof MndaForm, PartyKey> | PartyField;
export type FormErrors = Partial<Record<FieldPath, string>>;

const MAX_YEARS = 99;

const REQUIRED_FIELD_LABELS = {
  purpose: "Purpose",
  jurisdiction: "Jurisdiction",
} as const;

const PARTY_LABELS: Record<PartyKey, string> = { party1: "Party 1", party2: "Party 2" };

const PARTY_FIELD_LABELS: Record<keyof PartyDetails, string> = {
  company: "company",
  signatoryName: "signatory name",
  signatoryTitle: "signatory title",
  noticeAddress: "notice address",
};

// The signature block must stay on one page, so its contents are limited to
// what fits even when set in the widest characters.
const MAX_PARTY_FIELD_LENGTH = 120;
const MAX_NOTICE_ADDRESS_LENGTH = 200;
const MAX_NOTICE_ADDRESS_LINES = 6;

const MIN_EFFECTIVE_DATE = "2000-01-01";
const MAX_EFFECTIVE_DATE = "2099-12-31";

const emptyParty = (): PartyDetails => ({
  company: "",
  signatoryName: "",
  signatoryTitle: "",
  noticeAddress: "",
});

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Initial form state, using the defaults suggested by the cover page template. */
export function createDefaultForm(today: Date): MndaForm {
  return {
    purpose:
      "Evaluating whether to enter into a business relationship with the other party.",
    effectiveDate: toIsoDate(today),
    mndaTerm: "fixed",
    mndaTermYears: "1",
    confidentialityTerm: "fixed",
    confidentialityTermYears: "1",
    governingLaw: "",
    jurisdiction: "",
    modifications: "",
    party1: emptyParty(),
    party2: emptyParty(),
  };
}

/** Whether this is an ISO date that exists, unlike 2027-02-30. */
export function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(`${value}T`);
}

export function isValidYears(value: string): boolean {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_YEARS;
}

/** Characters the PDF font has no glyph for; they would be garbled or missing in the agreement. */
function unsupportedCharacters(value: string): string[] {
  const unsupported = [...value].filter((character) => {
    const codePoint = character.codePointAt(0)!;
    return (
      !/[\t\r\n]/.test(character) &&
      !FONT_COVERAGE.some(([start, end]) => codePoint >= start && codePoint <= end)
    );
  });
  return [...new Set(unsupported)];
}

function checkText(value: string, label: string): string | undefined {
  if (!value.trim()) return `${label} is required.`;
  const unsupported = unsupportedCharacters(value);
  if (unsupported.length > 0) {
    return `${label} contains characters the PDF can't display: ${unsupported.slice(0, 5).join(" ")}`;
  }
}

function checkPartyField(value: string, party: PartyKey, field: keyof PartyDetails): string | undefined {
  const label = `${PARTY_LABELS[party]} ${PARTY_FIELD_LABELS[field]}`;
  const isAddress = field === "noticeAddress";
  const maxLength = isAddress ? MAX_NOTICE_ADDRESS_LENGTH : MAX_PARTY_FIELD_LENGTH;
  const text = value.trim();
  if (text.length > maxLength) return `${label} must be at most ${maxLength} characters.`;
  if (isAddress && text.split("\n").length > MAX_NOTICE_ADDRESS_LINES) {
    return `${label} must be at most ${MAX_NOTICE_ADDRESS_LINES} lines.`;
  }
  return checkText(value, label);
}

function checkGoverningLaw(value: string): string | undefined {
  if (!value.trim()) return "Governing law is required.";
  if (!(US_STATES as readonly string[]).includes(value)) return "Governing law must be a US state.";
}

function checkEffectiveDate(value: string): string | undefined {
  if (!value) return "Effective date is required.";
  // ISO dates of equal length sort chronologically as strings.
  if (!isRealDate(value) || value < MIN_EFFECTIVE_DATE || value > MAX_EFFECTIVE_DATE) {
    return "Effective date must be a real date from 2000 to 2099.";
  }
}

/** Returns an error per invalid field; an empty object means ready to download. */
export function validateForm(form: MndaForm): FormErrors {
  const errors: FormErrors = {};
  const set = (path: FieldPath, error: string | undefined) => {
    if (error) errors[path] = error;
  };

  for (const path of Object.keys(REQUIRED_FIELD_LABELS) as (keyof typeof REQUIRED_FIELD_LABELS)[]) {
    set(path, checkText(form[path], REQUIRED_FIELD_LABELS[path]));
  }
  set("governingLaw", checkGoverningLaw(form.governingLaw));
  set("effectiveDate", checkEffectiveDate(form.effectiveDate));
  for (const party of ["party1", "party2"] as const) {
    for (const field of Object.keys(PARTY_FIELD_LABELS) as (keyof PartyDetails)[]) {
      set(`${party}.${field}`, checkPartyField(form[party][field], party, field));
    }
  }
  if (form.modifications.trim()) {
    set("modifications", checkText(form.modifications, "Modifications"));
  }

  const yearsError = `must be a whole number of years from 1 to ${MAX_YEARS}.`;
  if (form.mndaTerm === "fixed" && !isValidYears(form.mndaTermYears)) {
    errors.mndaTermYears = `MNDA term ${yearsError}`;
  }
  if (form.confidentialityTerm === "fixed" && !isValidYears(form.confidentialityTermYears)) {
    errors.confidentialityTermYears = `Term of confidentiality ${yearsError}`;
  }
  return errors;
}
