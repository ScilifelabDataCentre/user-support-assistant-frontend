import { describe, expect, it } from 'vitest';

import type { EdgeEmail } from '@/lib/messages';
import { decideEmailUpdate } from '@/lib/question-box';

function email(emailId: string, text: string): EdgeEmail {
  return { status: 'expanded', ticketId: 'KTH-INC-1', sender: 'a', date: 'd', text, emailId };
}

describe('decideEmailUpdate', () => {
  const first = email('1', 'First email');
  const second = email('2', 'Second email');

  it('loads the first email into an empty box', () => {
    expect(decideEmailUpdate(null, '', first)).toBe('load');
  });

  it('does nothing for the email already loaded', () => {
    expect(decideEmailUpdate(first, 'First email', email('1', 'First email'))).toBe('same');
  });

  it('replaces an unedited email with a new one (ticket switched)', () => {
    expect(decideEmailUpdate(first, 'First email', second)).toBe('load');
  });

  it('does not overwrite edited text: offers the new email instead', () => {
    expect(decideEmailUpdate(first, 'First email, edited', second)).toBe('offer');
  });

  it('does not overwrite text the user typed or pasted into an empty box', () => {
    expect(decideEmailUpdate(null, 'My own question', first)).toBe('offer');
  });

  it('loads into a box the user cleared', () => {
    expect(decideEmailUpdate(first, '  ', second)).toBe('load');
  });
});
