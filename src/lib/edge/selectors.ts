/**
 * Every CSS selector and pattern used to read the Edge (Efecte) ticket page.
 *
 * Efecte upgrades can change the page: when extraction breaks, fix it here.
 * Checked against Edge in December 2026 (see tests/fixtures/edge-email-table.ts).
 *
 * The "Communication" section of a ticket lists its emails, newest first:
 *
 *   .email-table
 *     .email-row                      one per email (the first one is the latest)
 *       .email-message
 *         .email-top
 *           .email-sender             "Name (address)" or "address"
 *           .email-date               "YYYY-MM-DD HH:MM", also in the DOM when hidden
 *         .email-message-summary      only while the row is collapsed
 *         .email-message-content      only while the row is expanded
 *           p.address-info-field      "To:", "Cc:", "Ticket ID: [#ID:KTH-INC-…#]"
 *           .body-container           the full email (it quotes the earlier ones)
 */
export const SELECTORS = {
  emailTable: '.email-table',
  emailRow: '.email-table .email-row',
  sender: '.email-sender',
  date: '.email-date',
  expandedContent: '.email-message-content',
  body: '.email-message-content .body-container',
  addressInfoField: '.email-message-content .address-info-field',
} as const;

/** Ticket ID, e.g. KTH-INC-5435136, in the page title "Edge | KTH-INC-5435136-<subject>". */
export const TICKET_ID_PATTERN = /KTH-INC-\d+/;
