import type { StandardTerms } from "./terms";

/** Applies if another field is filled in or, with `is`, has a certain value. */
interface Condition {
  field: string;
  is?: string;
}

export interface Field {
  key: string;
  /** For a value that the standard terms refer to, exactly the name they use. */
  label: string;
  /** Other forms of the name in the standard terms, such as a plural. */
  aliases?: string[];
  /** What the AI is told about the field. */
  guide: string;
  type?: "text" | "date" | "years" | "choice" | "usState";
  optional?: boolean;
  when?: Condition;
  /** A suggested value; "today" for the user's current date. */
  default?: string;
  /** Shown while a needed value is missing; the label by default. */
  placeholder?: string;
  /** Shown for an optional value that isn't set; "None" by default. */
  emptyText?: string;
  /** For a choice. The text can refer to other fields, such as {mndaTermYears}. */
  options?: { value: string; text: string }[];
}

export interface CoverPageDefinition {
  introTitle: string;
  intro: string;
  sections: { title: string; hint?: string; paragraphs?: string[]; choice?: string }[];
  signingStatement: string;
  attribution: string;
}

/** One of the files in the repo's documents directory, which the backend uses too. */
export interface Definition {
  template: string;
  /** The roles of party 1 and party 2. */
  parties: [string, string];
  /** What the standard terms call the document that holds these values, if not a cover page. */
  alsoServesAs?: string;
  fields: Field[];
  requireOneOf?: { fields: string[]; message: string };
  /** Official wording. Without it, a cover page is generated that lists the fields. */
  coverPage?: CoverPageDefinition;
}

/** Everything needed to draft one kind of document. */
export interface DocumentType {
  id: string;
  name: string;
  description: string;
  definition: Definition;
  terms: StandardTerms;
}
