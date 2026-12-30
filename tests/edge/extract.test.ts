import { beforeEach, describe, expect, it } from 'vitest';

import { makeEmailId } from '@/lib/edge/email-id';
import { ExpandedEmails, readEdgePage, readTicketId } from '@/lib/edge/extract';

import {
  LATEST_DATE,
  LATEST_SENDER,
  LATEST_TEXT,
  TICKET_ID,
  renderEdgePage,
} from '../fixtures/edge-email-table';

/** Expand the email in row `index`, as Edge does when the user clicks it. */
function expand(index: number, text: string): void {
  const row = document.querySelectorAll('.email-row')[index]!;
  row.querySelector('.email-message-summary')!.outerHTML =
    `<div class="email-message-content"><p class="body-container">${text}</p></div>`;
}

function collapse(index: number): void {
  const row = document.querySelectorAll('.email-row')[index]!;
  row.querySelector('.email-message-content')!.outerHTML =
    '<div class="email-message-summary"></div>';
}

beforeEach(() => {
  document.title = '';
  document.body.innerHTML = '';
});

describe('the fixture', () => {
  it('has the email body inside <p class="body-container">, as Angular renders it', () => {
    renderEdgePage(document, { expanded: true });
    expect(document.querySelector('.body-container blockquote')).not.toBeNull();
  });
});

describe('readEdgePage', () => {
  it('reads the full text of the latest email when it is expanded', () => {
    renderEdgePage(document, { expanded: true });
    expect(readEdgePage(document)).toEqual({
      status: 'expanded',
      ticketId: TICKET_ID,
      sender: LATEST_SENDER,
      date: LATEST_DATE,
      text: LATEST_TEXT,
    });
  });

  it('reports that every email is collapsed, with the sender and date of the latest', () => {
    renderEdgePage(document, { expanded: false });
    expect(readEdgePage(document)).toEqual({
      status: 'collapsed',
      ticketId: TICKET_ID,
      sender: LATEST_SENDER,
      date: LATEST_DATE,
    });
  });

  it('reads the date also while Edge hides it', () => {
    renderEdgePage(document, { expanded: true, dateHidden: true });
    expect(readEdgePage(document)).toMatchObject({ date: LATEST_DATE });
  });

  it('reads an older email when that one is expanded', () => {
    renderEdgePage(document, { expanded: false });
    expand(1, 'Older email');
    expect(readEdgePage(document)).toEqual({
      status: 'expanded',
      ticketId: TICKET_ID,
      sender: 'support@example.org',
      date: '2024-10-31 17:14',
      text: 'Older email',
    });
  });

  it('reads the email expanded last when several are expanded', () => {
    const emails = new ExpandedEmails();
    const read = () => readEdgePage(document, emails);
    renderEdgePage(document, { expanded: true });
    expect(read()).toMatchObject({ text: LATEST_TEXT });
    expand(2, 'Oldest email');
    expect(read()).toMatchObject({ text: 'Oldest email' });
    expand(1, 'Older email');
    expect(read()).toMatchObject({ text: 'Older email' });
    // Nothing changed, or Edge rendered the list again: still the same email.
    document.body.innerHTML = String(document.body.innerHTML);
    expect(read()).toMatchObject({ text: 'Older email' });
    // Back to the one expanded before it.
    collapse(1);
    expect(read()).toMatchObject({ text: 'Oldest email' });
    collapse(2);
    collapse(0);
    expect(read()).toMatchObject({ status: 'collapsed' });
  });

  it('reports a page without emails', () => {
    document.title = `Edge | ${TICKET_ID}-Subject`;
    expect(readEdgePage(document)).toEqual({ status: 'no-emails', ticketId: TICKET_ID });
  });
});

describe('readTicketId', () => {
  it('reads the ticket ID from the page title', () => {
    document.title = 'Edge | KTH-INC-5435136-Cannot log in';
    expect(readTicketId(document)).toBe('KTH-INC-5435136');
  });

  it('falls back to the "Ticket ID" line of the expanded email', () => {
    renderEdgePage(document, { expanded: true, title: 'Edge' });
    expect(readTicketId(document)).toBe(TICKET_ID);
  });

  it('is null when neither has one', () => {
    renderEdgePage(document, { expanded: false, title: 'Edge' });
    expect(readTicketId(document)).toBeNull();
  });
});

describe('makeEmailId', () => {
  it('is a stable SHA-256 hex string', async () => {
    const id = await makeEmailId(TICKET_ID, LATEST_SENDER, LATEST_DATE);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(await makeEmailId(TICKET_ID, LATEST_SENDER, LATEST_DATE)).toBe(id);
  });

  it('differs between emails', async () => {
    const id = await makeEmailId(TICKET_ID, LATEST_SENDER, LATEST_DATE);
    expect(await makeEmailId(TICKET_ID, LATEST_SENDER, '2024-10-31 16:52')).not.toBe(id);
    expect(await makeEmailId('KTH-INC-1', LATEST_SENDER, LATEST_DATE)).not.toBe(id);
  });
});
