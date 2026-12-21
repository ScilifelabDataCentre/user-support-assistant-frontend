/**
 * Messages between the content script (in the Edge tab) and the side panel.
 *
 *   side panel → content script  GetEdgeState    "what does the page show now?"
 *                                                (the reply is an EdgeState)
 *   content script → side panel  EdgeStateChanged  sent whenever that changes;
 *                                                lost if the panel is closed
 */
import type { EdgePage } from './edge/extract';

type ExpandedPage = Extract<EdgePage, { status: 'expanded' }>;

/** What the Edge page shows, with the email_id of an expanded latest email. */
export type EdgeState = Exclude<EdgePage, ExpandedPage> | (ExpandedPage & { emailId: string });

/** The latest email, read in full. */
export type EdgeEmail = ExpandedPage & { emailId: string };

export const GET_EDGE_STATE = 'edge-assistant/get-state';
export const EDGE_STATE_CHANGED = 'edge-assistant/state-changed';

export interface GetEdgeState {
  type: typeof GET_EDGE_STATE;
}

export interface EdgeStateChanged {
  type: typeof EDGE_STATE_CHANGED;
  state: EdgeState;
}

function hasType(message: unknown, type: string): boolean {
  return (
    typeof message === 'object' && message !== null && (message as { type?: unknown }).type === type
  );
}

export function isGetEdgeState(message: unknown): message is GetEdgeState {
  return hasType(message, GET_EDGE_STATE);
}

export function isEdgeStateChanged(message: unknown): message is EdgeStateChanged {
  return hasType(message, EDGE_STATE_CHANGED);
}
