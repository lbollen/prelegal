/** A run of text with its formatting. */
export interface Inline {
  text: string;
  bold?: boolean;
  /** A reference to a value on the cover page. */
  term?: boolean;
  /** A value still to be filled in. */
  placeholder?: boolean;
  href?: string;
}

export interface Clause {
  /** 0 for a section such as "1.", up to 3 for "(i)". */
  depth: number;
  /** As the text refers to it: "1.", "1.1", "(a)" or "(i)". */
  number: string;
  content: Inline[];
}

export interface StandardTerms {
  title: string;
  clauses: Clause[];
  attribution?: Inline[];
}

const MARKUP =
  /(?<bold>\*\*)|<span(?<attributes>[^>]*)>|(?<close><\/span>)|<(?<url>https?:[^>]+)>|\[(?<linkText>[^\]]+)\]\((?<href>[^)]+)\)/g;

/** Parses the markup used in the templates, in which bold text and spans can contain each other. */
export function parseInline(markdown: string): Inline[] {
  const runs: Inline[] = [];
  const spans: string[] = [];
  let isBold = false;
  let position = 0;

  function add(text: string, href?: string) {
    if (!text) return;
    if (/\*\*|<\/?\w/.test(text)) throw new Error(`Unexpected markup: ${text}`);
    const run: Inline = { text };
    // A span with only an id is an anchor, which has no formatting.
    if (isBold || spans.some((attributes) => attributes.includes('class="header_'))) run.bold = true;
    if (spans.some((attributes) => attributes.includes("_link"))) run.term = true;
    if (href) run.href = href;
    runs.push(run);
  }

  for (const match of markdown.matchAll(MARKUP)) {
    add(markdown.slice(position, match.index));
    position = match.index + match[0].length;
    const { bold, attributes, close, url, linkText, href } = match.groups!;
    if (bold) isBold = !isBold;
    else if (attributes !== undefined) spans.push(attributes);
    else if (close) {
      if (spans.pop() === undefined) throw new Error(`Unexpected </span>: ${markdown}`);
    } else add(linkText ?? url, href ?? url);
  }
  add(markdown.slice(position));
  if (isBold || spans.length > 0) throw new Error(`Unclosed markup: ${markdown}`);
  return runs;
}

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

/** The number that the template gives an item, by depth and position. */
function templateNumber(depth: number, position: number): string {
  if (depth < 2) return String(position);
  return depth === 2 ? String.fromCharCode(96 + position) : ROMAN[position - 1];
}

/**
 * Parses the standard terms in the templates directory: a title, then clauses nested with
 * four spaces per level, one per line, and sometimes a final attribution. Throws on any other
 * shape, so that a template change can never silently drop text or break a cross-reference.
 */
export function parseStandardTerms(markdown: string): StandardTerms {
  const [heading, ...lines] = markdown.split("\n").filter((line) => line.trim());
  if (!heading?.startsWith("# ")) throw new Error("Unexpected format: missing title");

  const clauses: Clause[] = [];
  let attribution: Inline[] | undefined;
  const positions: number[] = [];
  for (const [index, line] of lines.entries()) {
    const match = /^((?: {4})*)(\w+)\. +(\S.*)$/.exec(line.trimEnd());
    if (!match && index === lines.length - 1 && clauses.length > 0) {
      attribution = parseInline(line.trim());
      continue;
    }
    const depth = match ? match[1].length / 4 : 0;
    positions.length = Math.min(positions.length, depth + 1);
    positions[depth] = (positions[depth] ?? 0) + 1;
    if (!match || depth > 3 || positions.includes(undefined!) || match[2] !== templateNumber(depth, positions[depth])) {
      throw new Error(`Unexpected format at: ${line}`);
    }
    const number =
      depth === 0 ? `${match[2]}.` : depth === 1 ? positions.join(".") : `(${match[2]})`;
    clauses.push({ depth, number, content: parseInline(match[3]) });
  }

  // In nested terms the top level only has section titles, one of which lacks the markup.
  if (clauses.some(({ depth }) => depth > 0)) {
    for (const { depth, content } of clauses) {
      if (depth === 0) for (const run of content) run.bold = true;
    }
  }
  return { title: heading.slice(2).trim(), clauses, attribution };
}
