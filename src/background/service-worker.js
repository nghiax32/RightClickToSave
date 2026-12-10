import { buildItem } from '../core/capture.js';
import { flash, FAILURE, SUCCESS } from '../core/feedback.js';
import { getSettings } from '../core/settings.js';
import { putItem } from '../core/store.js';
import { resetFailed, syncItemNow, syncPending } from '../core/sync.js';
import { initialSyncState } from '../savers/index.js';

const MENU_ID = 'save';
const SYNC_ALARM = 'sync-pending';
const SYNC_PERIOD_MINUTES = 5;

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Save for later',
    contexts: ['selection', 'link', 'image', 'page'],
  });
  await chrome.alarms.create(SYNC_ALARM, { periodInMinutes: SYNC_PERIOD_MINUTES });
});

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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
