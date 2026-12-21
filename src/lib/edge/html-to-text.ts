/**
 * Turn the HTML of an email body into plain text that keeps its line breaks.
 *
 * Follows the rules of the browser's `innerText` for the elements emails use
 * (`<br>` = one line break, block elements start and end a line, `<p>` adds a
 * blank line, runs of white space collapse), but does not depend on the page's
 * CSS or on layout. So the result is the same in the browser and in tests, and
 * Edge's own styling of the body cannot change what is sent.
 *
 * Then each line is trimmed and runs of blank lines are reduced to one: emails
 * written in rich-text editors are full of empty `<div><br></div>` lines.
 */

/** Elements whose text is not part of the email. */
const SKIPPED = new Set(['script', 'style', 'template', 'head', 'title', 'noscript']);

/** Elements that start and end a line. */
const BLOCKS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'dd',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'pre',
  'section',
  'table',
  'tr',
  'ul',
]);

/** Elements that start and end a paragraph (a blank line before and after). */
const PARAGRAPHS = new Set(['p']);

/** A piece of text, or the number of line breaks needed at this point. */
type Piece = string | number;

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

function collect(node: Node, pieces: Piece[], inPre: boolean): void {
  if (node.nodeType === TEXT_NODE) {
    const text = (node as Text).data;
    pieces.push(inPre ? text : text.replace(/[ \t\n\r\f]+/g, ' '));
    return;
  }
  if (node.nodeType !== ELEMENT_NODE) return;

  const tag = (node as Element).localName;
  if (SKIPPED.has(tag)) return;
  if (tag === 'br') {
    pieces.push('\n');
    return;
  }
  if (tag === 'td' || tag === 'th') pieces.push(' ');

  const breaks = PARAGRAPHS.has(tag) ? 2 : BLOCKS.has(tag) ? 1 : 0;
  if (breaks) pieces.push(breaks);
  for (const child of Array.from(node.childNodes)) collect(child, pieces, inPre || tag === 'pre');
  if (breaks) pieces.push(breaks);
}

/** Number of line breaks at the end of `text`, ignoring spaces after them. */
function trailingBreaks(text: string): number {
  const tail = /(?:\n[ \u00a0]*)*$/.exec(text)?.[0] ?? '';
  return tail.split('\n').length - 1;
}

/** Join the pieces: a run of line-break counts becomes its largest count, none
 * are added at the very start or end, and breaks already there (from a `<br>`
 * at the end of a block) count towards it, as in the rendered page. */
function join(pieces: Piece[]): string {
  let text = '';
  let pending = 0;
  for (const piece of pieces) {
    if (typeof piece === 'number') {
      pending = Math.max(pending, piece);
      continue;
    }
    if (piece === '') continue;
    if (pending && text !== '') {
      text += '\n'.repeat(Math.max(0, pending - trailingBreaks(text)));
    }
    pending = 0;
    text += piece;
  }
  return text;
}

/** Trim every line and keep at most one blank line in a row. */
function tidy(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Plain text of `root` and everything in it. */
export function htmlToText(root: Node): string {
  const pieces: Piece[] = [];
  for (const child of Array.from(root.childNodes)) collect(child, pieces, false);
  return tidy(join(pieces));
}
