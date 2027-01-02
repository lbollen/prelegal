import type { Definition, Field } from "./definition";
import { FONT_COVERAGE } from "./fontCoverage";
import { US_STATES } from "./usStates";
import { isApplicable, type PartyDetails, type Values } from "./values";

const MAX_YEARS = 99;
const MIN_DATE = "2000-01-01";
const MAX_DATE = "2099-12-31";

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

function checkPartyField(value: string, role: string, field: keyof PartyDetails): string | undefined {
  const label = `${role} ${PARTY_FIELD_LABELS[field]}`;
  const isAddress = field === "noticeAddress";
  const maxLength = isAddress ? MAX_NOTICE_ADDRESS_LENGTH : MAX_PARTY_FIELD_LENGTH;
  const text = value.trim();
  if (text.length > maxLength) return `${label} must be at most ${maxLength} characters.`;
  if (isAddress && text.split("\n").length > MAX_NOTICE_ADDRESS_LINES) {
    return `${label} must be at most ${MAX_NOTICE_ADDRESS_LINES} lines.`;
  }
  return checkText(value, label);
}

function checkField({ label, type, optional }: Field, value: string): string | undefined {
  if (!value.trim()) return optional ? undefined : `${label} is required.`;
  switch (type) {
    case "date":
      // ISO dates of equal length sort chronologically as strings.
      if (isRealDate(value) && value >= MIN_DATE && value <= MAX_DATE) return;
      return `${label} must be a real date from 2000 to 2099.`;
    case "years":
      if (isValidYears(value)) return;
      return `${label} must be a whole number from 1 to ${MAX_YEARS}.`;
    case "usState":
      if ((US_STATES as readonly string[]).includes(value)) return;
      return `${label} must be a US state.`;
    default:
      return checkText(value, label);
  }
}

/** Returns what is missing or invalid; an empty list means ready to download. */
export function validate(definition: Definition, { fields, ...parties }: Values): string[] {
  const errors = definition.fields
    .filter((field) => isApplicable(definition, field, fields))
    .map((field) => checkField(field, fields[field.key]));
  const { requireOneOf } = definition;
  if (requireOneOf && requireOneOf.fields.every((key) => !fields[key].trim())) {
    errors.push(requireOneOf.message);
  }
  for (const [index, party] of [parties.party1, parties.party2].entries()) {
    for (const field of Object.keys(PARTY_FIELD_LABELS) as (keyof PartyDetails)[]) {
      errors.push(checkPartyField(party[field], definition.parties[index], field));
    }
  }
  return errors.filter((error) => error !== undefined);
}
