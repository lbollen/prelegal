export interface PartyDetails {
  company: string;
  signatoryName: string;
  signatoryTitle: string;
  noticeAddress: string;
}

export interface MndaForm {
  purpose: string;
  /** ISO calendar date, as produced by `<input type="date">`. */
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
  effectiveDate: "Effective date",
  governingLaw: "Governing law",
  jurisdiction: "Jurisdiction",
} as const;

const PARTY_FIELD_LABELS: Record<keyof PartyDetails, string> = {
  company: "Company",
  signatoryName: "Signatory name",
  signatoryTitle: "Signatory title",
  noticeAddress: "Notice address",
};

// The PDF font covers Latin, Greek and Cyrillic. Anything else would be
// silently dropped from the downloaded agreement, so it is rejected instead.
const UNSUPPORTED_CHARACTER =
  /[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]|\p{Emoji_Presentation}/u;

const emptyParty = (): PartyDetails => ({
  company: "",
  signatoryName: "",
  signatoryTitle: "",
  noticeAddress: "",
});

function toIsoDate(date: Date): string {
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

export function isValidYears(value: string): boolean {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_YEARS;
}

function checkText(value: string, label: string): string | undefined {
  if (!value.trim()) return `${label} is required.`;
  if (UNSUPPORTED_CHARACTER.test(value)) {
    return `${label} contains characters the PDF can't display.`;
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
  for (const party of ["party1", "party2"] as const) {
    for (const field of Object.keys(PARTY_FIELD_LABELS) as (keyof PartyDetails)[]) {
      set(`${party}.${field}`, checkText(form[party][field], PARTY_FIELD_LABELS[field]));
    }
  }
  if (form.modifications.trim()) {
    set("modifications", checkText(form.modifications, "Modifications"));
  }

  const yearsError = `Enter a whole number of years from 1 to ${MAX_YEARS}.`;
  if (form.mndaTerm === "fixed" && !isValidYears(form.mndaTermYears)) {
    errors.mndaTermYears = yearsError;
  }
  if (form.confidentialityTerm === "fixed" && !isValidYears(form.confidentialityTermYears)) {
    errors.confidentialityTermYears = yearsError;
  }
  return errors;
}
