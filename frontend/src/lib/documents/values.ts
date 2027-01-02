import type { Definition, Field } from "./definition";

export interface PartyDetails {
  company: string;
  signatoryName: string;
  signatoryTitle: string;
  noticeAddress: string;
}

/** What has been filled in for a document. The fields depend on its definition. */
export interface Values {
  fields: Record<string, string>;
  party1: PartyDetails;
  party2: PartyDetails;
}

/** The AI's changes: a missing value is unchanged and an empty one is cleared. */
export interface Updates {
  fields: Record<string, string>;
  party1: Partial<PartyDetails>;
  party2: Partial<PartyDetails>;
}

/** Fields that mean the same in every document. */
const CARRIED_FIELDS = ["effectiveDate", "product", "governingLaw", "chosenCourts"];

/** Ways in which the AI records that the user doesn't want an optional value. */
const NO_VALUE = /^(none|no|n\/a|not applicable)\.?$/i;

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

/** The initial values, with the suggestions from the definition. */
export function createValues(definition: Definition, today: Date): Values {
  const initial = ({ default: value = "" }: Field) => (value === "today" ? toIsoDate(today) : value);
  return {
    fields: Object.fromEntries(definition.fields.map((field) => [field.key, initial(field)])),
    party1: emptyParty(),
    party2: emptyParty(),
  };
}

/** Whether a field matters, given the field it depends on, which can itself depend on another. */
export function isApplicable(definition: Definition, { when }: Field, fields: Values["fields"]): boolean {
  if (!when) return true;
  const value = fields[when.field];
  const isMet = when.is ? value === when.is : value.trim() !== "";
  const parent = definition.fields.find(({ key }) => key === when.field)!;
  return isMet && isApplicable(definition, parent, fields);
}

export function applyUpdates(definition: Definition, values: Values, updates: Updates): Values {
  const fields = { ...values.fields, ...updates.fields };
  for (const { key, when, optional } of definition.fields) {
    const update = updates.fields[key];
    // Otherwise a target of "None" would count as a target, and need the values that go with it.
    if (optional && NO_VALUE.test(fields[key].trim())) fields[key] = "";
    if (!when?.is || update === undefined) continue;
    // "Make it 3 years" also means a fixed term, which the AI can forget to record.
    if (update && update !== values.fields[key] && updates.fields[when.field] === undefined) {
      fields[when.field] = when.is;
    }
    // The AI may clear the years of an open-ended term, but the agreement still shows that option.
    if (!update && fields[when.field] !== when.is) fields[key] = values.fields[key];
  }
  return {
    fields,
    party1: { ...values.party1, ...updates.party1 },
    party2: { ...values.party2, ...updates.party2 },
  };
}

/** Never combines the details of two companies, such as the name of one with the signatory of the other. */
function carryParty(from: PartyDetails, to: PartyDetails): PartyDetails {
  if (from.company !== to.company) return from.company ? from : to;
  const filled = Object.entries(from).filter(([, value]) => value.trim());
  return { ...to, ...Object.fromEntries(filled) };
}

/** Copies what has the same meaning in every document, such as the companies, to another draft. */
export function carryOver(definition: Definition, from: Values, to: Values, today: Date): Values {
  // A suggestion that was never changed must not replace what the user chose in the other draft.
  const initial = createValues(definition, today).fields;
  const shared = CARRIED_FIELDS.filter(
    (key) => key in to.fields && from.fields[key]?.trim() && from.fields[key] !== initial[key],
  );
  return {
    fields: { ...to.fields, ...Object.fromEntries(shared.map((key) => [key, from.fields[key]])) },
    party1: carryParty(from.party1, to.party1),
    party2: carryParty(from.party2, to.party2),
  };
}
