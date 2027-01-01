/** A run of text with at most one kind of emphasis. */
export interface Inline {
  text: string;
  /** `term` is a reference to a value on the cover page; `placeholder` is a value still to be filled in. */
  style?: "bold" | "term" | "placeholder";
  href?: string;
}

export interface Clause {
  number: string;
  content: Inline[];
}

export interface StandardTerms {
  title: string;
  clauses: Clause[];
  attribution: Inline[];
}

const INLINE_MARKUP =
  /\*\*(?<bold>.+?)\*\*|<span class="coverpage_link">(?<term>.+?)<\/span>|\[(?<linkText>[^\]]+)\]\((?<href>[^)]+)\)/g;

export function parseInline(markdown: string): Inline[] {
  const runs: Inline[] = [];
  let position = 0;
  for (const match of markdown.matchAll(INLINE_MARKUP)) {
    if (match.index > position) {
      runs.push({ text: markdown.slice(position, match.index) });
    }
    const { bold, term, linkText, href } = match.groups!;
    if (bold) runs.push({ text: bold, style: "bold" });
    else if (term) runs.push({ text: term, style: "term" });
    else runs.push({ text: linkText, href });
    position = match.index + match[0].length;
  }
  if (position < markdown.length) runs.push({ text: markdown.slice(position) });
  return runs;
}

/**
 * Parses `templates/Mutual-NDA.md`: a heading, numbered clauses, then an
 * attribution line. Throws on any other shape so that a template change can
 * never silently drop text from an agreement.
 */
export function parseStandardTerms(markdown: string): StandardTerms {
  const [heading, ...blocks] = markdown.trim().split(/\n\s*\n/);
  const attribution = blocks.pop();
  if (!heading.startsWith("# ") || !attribution) {
    throw new Error("Unexpected Standard Terms format: missing heading or attribution");
  }

  const clauses = blocks.map((block, index): Clause => {
    const match = /^(\d+)\. (.+)$/.exec(block.trim());
    if (!match || Number(match[1]) !== index + 1) {
      throw new Error(`Unexpected Standard Terms format at clause ${index + 1}`);
    }
    return { number: match[1], content: parseInline(match[2]) };
  });

  return {
    title: heading.slice(2).trim(),
    clauses,
    attribution: parseInline(attribution.trim()),
  };
}
