/**
 * The parts of a final answer: the reply itself and the "Sources:" list the
 * backend puts at its end. The side panel shows them apart, and Copy takes only
 * the reply, ready to paste into an email to the user.
 */

export interface AnswerParts {
  /** The reply, without the "Sources:" list. */
  body: string;
  /** The list below the "Sources:" line, or null if the answer has none. */
  sources: string | null;
}

/** A line that is only "Sources:" (maybe bold, maybe a heading, maybe without the colon). */
const SOURCES_LINE = /^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*|__)?Sources:?(?:\*\*|__)?:?[ \t]*$/gim;

/** An entry of the list: a line that starts with "[n]". */
const SOURCE_ENTRY = /^[ \t]*\[(\d+)\]/gm;

/** A citation in the reply, such as "[1]" or "[1, 2]"; not a Markdown link "[1](url)". */
const CITATION = /[ \t]*\[(\d+(?:[ \t]*,[ \t]*\d+)*)\](?!\()/g;

/** Split `answer` at its last "Sources:" line. */
export function splitAnswer(answer: string): AnswerParts {
  const matches = Array.from(answer.matchAll(SOURCES_LINE));
  const last = matches.at(-1);
  if (last?.index === undefined) return { body: answer.trim(), sources: null };
  const sources = answer.slice(last.index + last[0].length).trim();
  return { body: answer.slice(0, last.index).trim(), sources: sources || null };
}

/** An entry of the "Sources:" list. */
export interface SourceEntry {
  number: string;
  /** What it is, in Markdown: the page and its headings, or the ticket. */
  label: string;
  /** Its page; null for a ticket. */
  url: string | null;
}

/** The entries of the "Sources:" list, one "[n] label: url" or "[n] label" per line;
 * null if any line is something else. */
export function parseSources(sources: string): SourceEntry[] | null {
  const entries: SourceEntry[] = [];
  for (const line of sources.split('\n')) {
    if (line.trim() === '') continue;
    const entry = /^\[(\d+)\]\s+(.+)$/.exec(line.trim());
    if (!entry) return null;
    const text = entry[2]!;
    const linked = /^(.+?):?\s+(https?:\/\/\S+)$/i.exec(text);
    entries.push({
      number: entry[1]!,
      label: linked ? linked[1]! : text,
      url: linked ? linked[2]! : null,
    });
  }
  return entries.length > 0 ? entries : null;
}

/**
 * The text Copy puts on the clipboard: the reply without the "Sources:" list, and
 * without its citations of that list (they would point at nothing in an email).
 */
export function copyText(answer: string): string {
  const { body, sources } = splitAnswer(answer);
  if (!sources) return body;
  const listed = new Set(Array.from(sources.matchAll(SOURCE_ENTRY), (match) => match[1]));
  return body
    .replace(CITATION, (citation, numbers: string) =>
      numbers.split(',').every((n) => listed.has(n.trim())) ? '' : citation,
    )
    .trim();
}
