import { deleteItem, isItemKey, listItems, putItems, updateItem } from '../core/store.js';
import { parseImport, toJson, toMarkdown } from '../core/transfer.js';

const state = { status: 'inbox', query: '', items: [] };

const els = {
  search: document.getElementById('search'),
  filters: document.querySelectorAll('.filters button'),
  list: document.getElementById('list'),
  empty: document.getElementById('empty'),
  count: document.getElementById('count'),
  notice: document.getElementById('notice'),
  menu: document.querySelector('.menu'),
  importFile: document.getElementById('import-file'),
};

async function load() {
  state.items = await listItems();
  render();
}

function visibleItems() {
  const query = state.query.toLowerCase();
  return state.items.filter((item) => {
    if (state.status !== 'all' && item.status !== state.status) return false;
    if (!query) return true;
    return [item.title, item.text, item.url, item.sourceTitle, item.sourceUrl]
      .some((value) => value?.toLowerCase().includes(query));
  });
}

function render() {
  const items = visibleItems();
  els.list.replaceChildren(...items.map(renderItem));
  els.empty.hidden = items.length > 0;
  const inbox = state.items.filter((item) => item.status === 'inbox').length;
  els.count.textContent = `${inbox} in inbox · ${state.items.length} total`;
}

// Saved content comes from arbitrary pages: build nodes with textContent only.
function renderItem(item) {
  const li = el('li', { className: `item ${item.status}` });
  li.dataset.id = item.id;

  const meta = el('div', { className: 'meta' });
  meta.append(el('span', { className: 'tag', textContent: item.type }));
  meta.append(el('time', { dateTime: item.savedAt, textContent: formatDate(item.savedAt) }));
  for (const [name, sync] of Object.entries(item.sync ?? {})) {
    const tag = el('span', { className: `tag ${sync.state}`, textContent: `${name}: ${sync.state}` });
    if (sync.error) tag.title = sync.error;
    meta.append(tag);
  }
  li.append(meta);

  li.append(link(item.url, item.title, 'title'));

  if (item.text && item.text !== item.title) {
    const quote = el('blockquote', { textContent: item.text, title: 'Click to expand' });
    quote.addEventListener('click', () => quote.classList.toggle('expanded'));
    li.append(quote);
  }

  if (item.sourceUrl && item.sourceUrl !== item.url) {
    const source = el('div', { className: 'source' });
    source.append('from ', link(item.sourceUrl, item.sourceTitle || item.sourceUrl));
    li.append(source);
  }

  const actions = el('div', { className: 'actions' });
  actions.append(
    el('button', { type: 'button', textContent: item.status === 'done' ? 'Move to inbox' : 'Done', dataset: { action: 'toggle' } }),
    el('button', { type: 'button', textContent: 'Copy', dataset: { action: 'copy' } }),
    el('button', { type: 'button', textContent: 'Delete', dataset: { action: 'delete' } }),
  );
  li.append(actions);
  return li;
}

function link(url, text, className = '') {
  if (!isSafeUrl(url)) return el('span', { className, textContent: text });
  return el('a', { className, href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text });
}

function isSafeUrl(url) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function el(tag, props = {}) {
  const { dataset, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (dataset) Object.assign(node.dataset, dataset);
  return node;
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function notify(message, isError = false) {
  els.notice.textContent = message;
  els.notice.classList.toggle('error', isError);
  els.notice.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { els.notice.hidden = true; }, 4000);
}

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = el('a', { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

// --- Events ---

els.search.addEventListener('input', () => {
  state.query = els.search.value.trim();
  render();
});

for (const button of els.filters) {
  button.addEventListener('click', () => {
    state.status = button.dataset.status;
    for (const other of els.filters) other.setAttribute('aria-pressed', String(other === button));
    render();
  });
}

els.list.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.closest('.item').dataset.id;
  const item = state.items.find((candidate) => candidate.id === id);
  if (!item) return;

  switch (button.dataset.action) {
    case 'toggle':
      await updateItem(id, (current) => ({ ...current, status: current.status === 'done' ? 'inbox' : 'done' }));
      break;
    case 'copy':
      await navigator.clipboard.writeText(item.url ? `${item.title}\n${item.url}` : item.text || item.title);
      notify('Copied.');
      break;
    case 'delete':
      if (confirm(`Delete "${item.title}"?`)) await deleteItem(id);
      break;
  }
});

document.getElementById('export-json').addEventListener('click', async () => {
  els.menu.open = false;
  download(`rightclicktosave-${dateStamp()}.json`, toJson(await listItems()), 'application/json');
});

document.getElementById('export-md').addEventListener('click', async () => {
  els.menu.open = false;
  download(`rightclicktosave-${dateStamp()}.md`, toMarkdown(await listItems()), 'text/markdown');
});

document.getElementById('import').addEventListener('click', () => {
  els.menu.open = false;
  els.importFile.click();
});

els.importFile.addEventListener('change', async () => {
  const file = els.importFile.files[0];
  els.importFile.value = '';
  if (!file) return;
  try {
    const { items, skipped } = parseImport(await file.text());
    // Existing items are kept as they are, including their sync state.
    const existing = new Set((await listItems()).map((item) => item.id));
    const added = items.filter((item) => !existing.has(item.id));
    await putItems(added);
    const notes = [];
    if (items.length > added.length) notes.push(`${items.length - added.length} already present`);
    if (skipped) notes.push(`${skipped} invalid`);
    notify(`Imported ${added.length} item(s)${notes.length ? ` (skipped: ${notes.join(', ')})` : ''}.`);
  } catch (error) {
    notify(`Import failed: ${error.message}`, true);
  }
});

document.getElementById('open-options').addEventListener('click', () => {
  els.menu.open = false;
  chrome.runtime.openOptionsPage();
});

// Shown only when the panel floats over a page as an iframe.
const closeButton = document.getElementById('close');
closeButton.hidden = window.top === window;
closeButton.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'close-panel' }));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some(isItemKey)) load();
});

load();
