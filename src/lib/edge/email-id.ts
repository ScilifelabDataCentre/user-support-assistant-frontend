/**
 * email_id sent to POST /api/support/answer.
 *
 * Edge's email rows have no stable ID in the page, so the ID is a SHA-256 hash of
 * what identifies the email: its ticket, sender and date. The same email always
 * gives the same ID, so the backend can group the requests made for one email.
 */
export async function makeEmailId(
  ticketId: string | null,
  sender: string,
  date: string,
): Promise<string> {
  const data = new TextEncoder().encode([ticketId ?? '', sender, date].join('\n'));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
