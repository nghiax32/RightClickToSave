import { buildItem } from '../core/capture.js';
import { flash, FAILURE, SUCCESS } from '../core/feedback.js';
import { getSettings } from '../core/settings.js';
import { putItem } from '../core/store.js';
import { resetFailed, syncItemNow, syncPending } from '../core/sync.js';
import { initialSyncState } from '../savers/index.js';

const MENU_ID = 'save';
const SYNC_ALARM = 'sync-pending';
const SYNC_PERIOD_MINUTES = 5;
const PANEL_PAGE = 'src/sidepanel/sidepanel.html';

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Save for later',
    contexts: ['selection', 'link', 'image', 'page'],
  });
  await chrome.alarms.create(SYNC_ALARM, { periodInMinutes: SYNC_PERIOD_MINUTES });
});

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(console.error);

// The panel floats over the page as an iframe, so the page keeps its width. Pages that cannot be
// scripted (chrome://, the Web Store, file:) get the side panel instead. sidePanel.open must run
// synchronously in the click handler to keep the user gesture, so the check is made on the URL.
chrome.action.onClicked.addListener((tab) => {
  if (!canOverlay(tab.url)) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
    return;
  }
  setPanel(tab.id, chrome.runtime.getURL(PANEL_PAGE));
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  save(info, tab);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'save-selection' || !tab) return;
  const selectionText = await readSelection(tab.id);
  save({ selectionText, pageUrl: tab.url }, tab);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM) syncPending().catch(console.error);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'close-panel') {
    if (sender.tab?.id !== undefined) setPanel(sender.tab.id, null);
    return false;
  }
  if (message?.type === 'sync-now') {
    syncPending().then(() => sendResponse({ ok: true }), (error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'retry-failed') {
    resetFailed()
      .then(async (count) => {
        await syncPending();
        sendResponse({ ok: true, count });
      })
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});

async function save(info, tab) {
  const tabId = tab?.id;
  let item;
  try {
    const settings = await getSettings();
    item = buildItem(info, tab, { sync: initialSyncState(settings) });
    await putItem(item);
  } catch (error) {
    console.error('Local save failed:', error);
    await flash(tabId, FAILURE);
    return;
  }
  await flash(tabId, SUCCESS);

  if (Object.keys(item.sync).length === 0) return;
  const synced = await syncItemNow(item.id).catch((error) => {
    console.error('Sync failed:', error);
    return false;
  });
  if (!synced) await flash(tabId, FAILURE);
}

// Returns the selected text of the tab (first non-empty frame), or '' when the page cannot be scripted.
async function readSelection(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => globalThis.getSelection()?.toString() ?? '',
    });
    return results.map((result) => result.result).find((text) => text?.trim()) ?? '';
  } catch {
    return '';
  }
}

function canOverlay(url) {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (!['http:', 'https:'].includes(protocol)) return false;
    if (hostname === 'chromewebstore.google.com') return false;
    return !(hostname === 'chrome.google.com' && pathname.startsWith('/webstore'));
  } catch {
    return false;
  }
}

// Toggles the floating panel in the tab's top frame; a null src only removes it.
function setPanel(tabId, src) {
  chrome.scripting.executeScript({ target: { tabId }, func: togglePanel, args: [src] }).catch(console.error);
}

// Runs in the page.
function togglePanel(src) {
  const id = 'rightclicktosave-panel';
  const existing = document.getElementById(id);
  if (existing || !src) {
    existing?.remove();
    return;
  }
  const frame = document.createElement('iframe');
  frame.id = id;
  frame.src = src;
  frame.allow = 'clipboard-write';
  const style = {
    all: 'initial',
    position: 'fixed',
    top: '0',
    right: '0',
    width: '360px',
    'max-width': '100vw',
    height: '100vh',
    border: '0',
    'border-left': '1px solid rgb(0 0 0 / 0.15)',
    'box-shadow': '-4px 0 16px rgb(0 0 0 / 0.15)',
    'z-index': '2147483647',
    display: 'block',
  };
  for (const [name, value] of Object.entries(style)) frame.style.setProperty(name, value, 'important');
  document.documentElement.append(frame);
}
