/**
 * Content script on the Edge pages: reads the expanded email of the open ticket and
 * tells the side panel. It only reads the page; it never changes anything in Edge.
 *
 * Edge is a single-page app: opening another ticket changes the URL hash and
 * re-renders the page without a reload, and expanding an email adds its text to
 * the page. So the page is read again after every change to it (throttled).
 */
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { EDGE_MATCH } from '@/lib/constants';
import { makeEmailId } from '@/lib/edge/email-id';
import { ExpandedEmails, readEdgePage } from '@/lib/edge/extract';
import { EDGE_STATE_CHANGED, isGetEdgeState, type EdgeState } from '@/lib/messages';

/** Read the page this long after it starts changing. */
const UPDATE_DELAY_MS = 300;

/** Which emails are expanded, and in what order the user expanded them. */
const expandedEmails = new ExpandedEmails();

async function readEdgeState(): Promise<EdgeState> {
  const page = readEdgePage(document, expandedEmails);
  if (page.status !== 'expanded') return page;
  return { ...page, emailId: await makeEmailId(page.ticketId, page.sender, page.date) };
}

export default defineContentScript({
  matches: [EDGE_MATCH],
  main(ctx) {
    let lastSent = '';
    let timer: ReturnType<typeof setTimeout> | undefined;

    /** Read the page; tell the side panel if what it shows has changed. */
    async function update(): Promise<void> {
      const state = await readEdgeState();
      const key = JSON.stringify(state);
      if (key === lastSent) return;
      lastSent = key;
      // Rejects when no side panel is open: it asks for the state when it opens.
      browser.runtime.sendMessage({ type: EDGE_STATE_CHANGED, state }).catch(() => {});
    }

    /** Read the page once, UPDATE_DELAY_MS after the first of a burst of changes
     * (later changes in the burst do not postpone it: Edge may never stop changing). */
    function scheduleUpdate(): void {
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        void update();
      }, UPDATE_DELAY_MS);
    }

    // The side panel asks when it opens, or when the user switches to this tab.
    // sendResponse + `return true` (not a returned promise) works in Chrome and Firefox.
    browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      if (!isGetEdgeState(message)) return false;
      void readEdgeState().then(sendResponse);
      return true;
    });

    // Any change to the page, the title included (it holds the ticket ID).
    const observer = new MutationObserver(scheduleUpdate);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    ctx.addEventListener(window, 'hashchange', scheduleUpdate);
    ctx.onInvalidated(() => {
      observer.disconnect();
      clearTimeout(timer);
    });

    scheduleUpdate();
  },
});
