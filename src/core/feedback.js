// Short-lived badge on the extension icon for one tab.

const CLEAR_AFTER_MS = 2000;

export const SUCCESS = { text: '✓', color: '#2e7d32' };
export const FAILURE = { text: '!', color: '#c62828' };

export async function flash(tabId, { text, color }) {
  if (tabId == null || tabId < 0) return;
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
    setTimeout(() => {
      chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    }, CLEAR_AFTER_MS);
  } catch {
    // The tab was closed; nothing to show.
  }
}
