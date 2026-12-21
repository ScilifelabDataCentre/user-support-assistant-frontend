/**
 * Rules of the side panel's email text box: when an email read from Edge may
 * replace what is in it.
 */
import type { EdgeEmail } from './messages';

/** What to do with an email just read from Edge. */
export type EmailUpdate =
  /** It is the email already in the box: nothing to do. */
  | 'same'
  /** Put it in the box. */
  | 'load'
  /** The user has edited the box: do not overwrite it; offer the email instead. */
  | 'offer';

/**
 * Decide what to do with `incoming`, given the email whose text was last put in
 * the box (`loaded`, null if none) and the text in the box now (`boxText`).
 */
export function decideEmailUpdate(
  loaded: EdgeEmail | null,
  boxText: string,
  incoming: EdgeEmail,
): EmailUpdate {
  if (loaded && loaded.emailId === incoming.emailId && loaded.text === incoming.text) return 'same';
  const edited = boxText !== (loaded?.text ?? '');
  return edited && boxText.trim() !== '' ? 'offer' : 'load';
}
