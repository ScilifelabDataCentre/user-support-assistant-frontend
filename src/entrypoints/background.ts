/**
 * Background script: the toolbar button opens the side panel.
 *
 * Chrome: the side panel opens on a click of the toolbar button (setPanelBehavior).
 * Firefox: the side panel is a sidebar (sidebar_action); a click toggles it.
 */
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

/** The part of Firefox's sidebarAction API used here (not in Chrome's types). */
interface SidebarAction {
  toggle(): Promise<void>;
}

export default defineBackground(() => {
  if (import.meta.env.FIREFOX) {
    const sidebarAction = (browser as unknown as { sidebarAction: SidebarAction }).sidebarAction;
    // Must be called straight from the click handler (it needs the user's gesture).
    browser.action.onClicked.addListener(() => void sidebarAction.toggle());
  } else {
    void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
});
