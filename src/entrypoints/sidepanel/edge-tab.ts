/**
 * Follow the tab the side panel belongs to: what its Edge page shows now.
 *
 * The panel asks the content script of the active tab when it opens and when
 * the user switches tab or the tab navigates; between those, the content script
 * of the active tab tells the panel of every change (EdgeStateChanged).
 */
import { browser } from 'wxt/browser';

import { EDGE_MATCH } from '@/lib/constants';
import { GET_EDGE_STATE, isEdgeStateChanged, type EdgeState } from '@/lib/messages';

/** What the active tab offers the panel. */
export type TabState =
  | EdgeState
  /** The active tab is not an Edge page. */
  | { status: 'not-edge' }
  /** An Edge page whose content script does not answer, even after adding it
   * again (for example, the extension may not access Edge). */
  | { status: 'no-script' };

const EDGE_PREFIX = EDGE_MATCH.replace(/\*$/, '');

export function isEdgeUrl(url: string | undefined): boolean {
  return url?.startsWith(EDGE_PREFIX) ?? false;
}

/** The content script's answer; undefined if the tab has no content script. */
async function askTab(tabId: number): Promise<EdgeState | undefined> {
  try {
    return (await browser.tabs.sendMessage(tabId, { type: GET_EDGE_STATE })) as
      EdgeState | undefined;
  } catch {
    return undefined;
  }
}

/**
 * Browsers only add content scripts to pages loaded after the extension was
 * installed, updated or reloaded: an Edge tab open from before has none. Add it
 * now and ask again, so the user does not have to reload Edge.
 */
async function injectAndAsk(tabId: number): Promise<EdgeState | undefined> {
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      files: ['/content-scripts/edge.js'],
    });
  } catch (error) {
    console.warn('Edge Assistant: could not add the content script to the Edge tab.', error);
    return undefined;
  }
  return askTab(tabId);
}

export class EdgeTab {
  private tabId: number | undefined;

  constructor(private readonly onChange: (state: TabState) => void) {
    browser.runtime.onMessage.addListener((message: unknown, sender) => {
      if (
        isEdgeStateChanged(message) &&
        sender.tab?.id !== undefined &&
        sender.tab.id === this.tabId
      ) {
        this.onChange(message.state);
      }
      return false;
    });
    browser.tabs.onActivated.addListener(() => void this.refresh());
    browser.tabs.onUpdated.addListener((tabId, change) => {
      if (tabId === this.tabId && (change.url !== undefined || change.status === 'complete')) {
        void this.refresh();
      }
    });
  }

  /** Ask the active tab what it shows now; report it to onChange and return it. */
  async refresh(): Promise<TabState> {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    this.tabId = tab?.id;
    let state: TabState;
    if (tab?.id === undefined || !isEdgeUrl(tab.url)) {
      state = { status: 'not-edge' };
    } else {
      state = (await askTab(tab.id)) ?? (await injectAndAsk(tab.id)) ?? { status: 'no-script' };
    }
    // The user may have switched tab while waiting for the reply.
    if (tab?.id === this.tabId) this.onChange(state);
    return state;
  }
}
