/**
 * Read the email the user has expanded in the open Edge ticket.
 *
 * The user expands any email in the Communication section; then its full text,
 * which quotes the emails before it, is in the page. If several are expanded, the
 * one expanded last counts. The extension never clicks or changes anything in Edge:
 * while every email is collapsed it reports that.
 */
import { htmlToText } from './html-to-text';
import { SELECTORS, TICKET_ID_PATTERN } from './selectors';

/** What the Edge page shows now. */
export type EdgePage =
  /** No email list on the page (no ticket open, or it is still loading). */
  | { status: 'no-emails'; ticketId: string | null }
  /** Every email is collapsed: only cut-off summaries are in the page. The sender and
   * date are those of the latest email. */
  | { status: 'collapsed'; ticketId: string | null; sender: string; date: string }
  /** An email is expanded: its full text is in `text`. */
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

/** Remembers the order in which emails were expanded, from one read of the page to the next. */
export class ExpandedEmails {
  /** Keys of the emails expanded at the last read; the one expanded last is at the end. */
  private order: string[] = [];

  /** The row expanded last, of those still expanded; null if all are collapsed. Of rows
   * expanded since the last read, the top one (the newest email) counts. */
  latest(rows: Element[]): Element | null {
    const expanded = new Map<string, Element>();
    const seen = new Map<string, number>();
    for (const row of rows) {
      // Not the element itself: Edge may render the list again. The number tells apart
      // emails with the same sender and minute.
      const email = JSON.stringify([
        cleanText(row.querySelector(SELECTORS.sender)),
        cleanText(row.querySelector(SELECTORS.date)),
      ]);
      const number = seen.get(email) ?? 0;
      seen.set(email, number + 1);
      if (row.querySelector(SELECTORS.body)) expanded.set(`${email} ${number}`, row);
    }
    const before = this.order.filter((key) => expanded.has(key));
    const added = [...expanded.keys()].filter((key) => !before.includes(key));
    this.order = [...before, ...added.reverse()];
    const last = this.order[this.order.length - 1];
    return last === undefined ? null : (expanded.get(last) ?? null);
  }
}

/** Read the email expanded last in the ticket open in `doc`. Pass the same
 * `expandedEmails` at every read of a page, to know which one that is. */
export function readEdgePage(doc: Document, expandedEmails = new ExpandedEmails()): EdgePage {
  const ticketId = readTicketId(doc);
  const rows = Array.from(doc.querySelectorAll(SELECTORS.emailRow));
  const row = expandedEmails.latest(rows) ?? rows[0];
  if (!row) return { status: 'no-emails', ticketId };

  const sender = cleanText(row.querySelector(SELECTORS.sender));
  const date = cleanText(row.querySelector(SELECTORS.date));
  const body = row.querySelector(SELECTORS.body);
  if (!body) {
    return { status: 'collapsed', ticketId, sender, date };
  }
  return { status: 'expanded', ticketId, sender, date, text: htmlToText(body) };
}
