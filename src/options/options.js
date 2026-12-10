import { getSettings, saveSettings } from '../core/settings.js';
import { isItemKey, listItems } from '../core/store.js';
import { NOTION_ORIGIN, parseDatabaseId, testConnection } from '../savers/notion.js';

const els = {
  form: document.getElementById('notion-form'),
  enabled: document.getElementById('notion-enabled'),
  token: document.getElementById('notion-token'),
  database: document.getElementById('notion-database'),
  test: document.getElementById('notion-test'),
  notionStatus: document.getElementById('notion-status'),
  summary: document.getElementById('sync-summary'),
  failedList: document.getElementById('failed-list'),
  retry: document.getElementById('retry-failed'),
  syncNow: document.getElementById('sync-now'),
  syncStatus: document.getElementById('sync-status'),
};

async function loadForm() {
  const { notion } = await getSettings();
  els.enabled.checked = notion.enabled;
  els.token.value = notion.token;
  els.database.value = notion.databaseId;
}

function formValues() {
  return {
    enabled: els.enabled.checked,
    token: els.token.value.trim(),
    databaseId: els.database.value.trim(),
  };
}

function show(target, message, kind = '') {
  target.textContent = message;
  target.className = kind;
}

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const notion = formValues();

  if (notion.enabled) {
    // permissions.request needs the user gesture, so it runs before any other await.
    const granted = await chrome.permissions.request({ origins: [NOTION_ORIGIN] });
    if (!granted) {
      show(els.notionStatus, 'Access to api.notion.com was not granted; Notion sync stays off.', 'error');
      return;
    }
    if (!notion.token || !parseDatabaseId(notion.databaseId)) {
      show(els.notionStatus, 'Enter a token and a valid database ID or URL.', 'error');
      return;
    }
  }

  const settings = await getSettings();
  await saveSettings({ ...settings, notion });
  if (!notion.enabled) await chrome.permissions.remove({ origins: [NOTION_ORIGIN] }).catch(() => {});
  show(els.notionStatus, notion.enabled ? 'Saved. New items will be sent to Notion.' : 'Saved. Notion sync is off.', 'ok');
});

els.test.addEventListener('click', async () => {
  const granted = await chrome.permissions.request({ origins: [NOTION_ORIGIN] });
  if (!granted) {
    show(els.notionStatus, 'Access to api.notion.com was not granted.', 'error');
    return;
  }
  show(els.notionStatus, 'Testing…');
  const result = await testConnection(formValues());
  if (result.ok) show(els.notionStatus, `Connected to “${result.title}”.`, 'ok');
  else show(els.notionStatus, result.error, 'error');
});

async function renderSyncStatus() {
  const items = await listItems();
  const counts = { pending: 0, synced: 0, failed: 0 };
  const failed = [];
  for (const item of items) {
    const notion = item.sync?.notion;
    if (!notion) continue;
    counts[notion.state] = (counts[notion.state] ?? 0) + 1;
    if (notion.state === 'failed') failed.push({ item, error: notion.error });
  }
  els.summary.textContent =
    `Notion: ${counts.synced} synced, ${counts.pending} pending, ${counts.failed} failed. ` +
    `${items.length} item(s) stored locally.`;

  els.failedList.replaceChildren(
    ...failed.map(({ item, error }) => {
      const li = document.createElement('li');
      li.textContent = item.title;
      const detail = document.createElement('span');
      detail.className = 'error';
      detail.textContent = error;
      li.append(detail);
      return li;
    }),
  );
}

async function sendToWorker(type, target) {
  show(target, 'Working…');
  const response = await chrome.runtime.sendMessage({ type });
  if (!response?.ok) show(target, response?.error ?? 'No response from the extension.', 'error');
  else show(target, type === 'retry-failed' ? `${response.count} item(s) queued again.` : 'Done.', 'ok');
}

els.retry.addEventListener('click', () => sendToWorker('retry-failed', els.syncStatus));
els.syncNow.addEventListener('click', () => sendToWorker('sync-now', els.syncStatus));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some(isItemKey)) renderSyncStatus();
});

loadForm();
renderSyncStatus();
