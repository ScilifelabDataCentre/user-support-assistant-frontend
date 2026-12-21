/**
 * Read the latest email of the open Edge ticket.
 *
 * The user expands the latest (top) email in the Communication section; then its
 * full text, which quotes the earlier emails, is in the page. The extension never
 * clicks or changes anything in Edge: while the top email is collapsed it reports
 * that, and the side panel asks the user to expand it.
 */
import { htmlToText } from './html-to-text';
import { SELECTORS, TICKET_ID_PATTERN } from './selectors';

/** What the Edge page shows now. */
export type EdgePage =
  /** No email list on the page (no ticket open, or it is still loading). */
  | { status: 'no-emails'; ticketId: string | null }
  /** The latest email is collapsed: only a cut-off summary is in the page. */
  | { status: 'collapsed'; ticketId: string | null; sender: string; date: string }
  /** The latest email is expanded: its full text is in `text`. */
  | { status: 'expanded'; ticketId: string | null; sender: string; date: string; text: string };

/** Text of an element with its white space collapsed; '' if there is no element.
 * textContent, not innerText: Edge hides the date while the mouse is over the
 * row, and innerText skips hidden elements. */
function cleanText(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Ticket ID from the page title; else from the "Ticket ID:" line of the expanded email. */
export function readTicketId(doc: Document): string | null {
  const fromTitle = TICKET_ID_PATTERN.exec(doc.title);
  if (fromTitle) return fromTitle[0];
  for (const field of Array.from(doc.querySelectorAll(SELECTORS.addressInfoField))) {
    const match = TICKET_ID_PATTERN.exec(field.textContent ?? '');
    if (match) return match[0];
  }
  return null;
}

/** Read the latest email of the ticket open in `doc`. */
export function readEdgePage(doc: Document): EdgePage {
  const ticketId = readTicketId(doc);
  const latest = doc.querySelector(SELECTORS.emailRow);
  if (!latest) return { status: 'no-emails', ticketId };

  const sender = cleanText(latest.querySelector(SELECTORS.sender));
  const date = cleanText(latest.querySelector(SELECTORS.date));
  const body = latest.querySelector(SELECTORS.body);
  if (!latest.querySelector(SELECTORS.expandedContent) || !body) {
    return { status: 'collapsed', ticketId, sender, date };
  }
  return { status: 'expanded', ticketId, sender, date, text: htmlToText(body) };
}
