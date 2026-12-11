import { deleteItem, deleteItems, isItemKey, listItems, putItems, updateItem } from '../core/store.js';
import { parseImport, toJson, toMarkdown } from '../core/transfer.js';

// selected: ids chosen in select mode, always a subset of the visible items.
const state = { status: 'inbox', query: '', items: [], selecting: false, selected: new Set(), confirmBulkDelete: false };

// 24x24 stroke icons for the item actions.
const ICONS = {
  done: ['M20 6 9 17l-5-5'],
  inbox: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
  copy: ['M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
    'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  delete: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
};
const SVG_NS = 'http://www.w3.org/2000/svg';

const els = {
  search: document.getElementById('search'),
  filters: document.querySelectorAll('.filters button'),
  list: document.getElementById('list'),
  empty: document.getElementById('empty'),
  count: document.getElementById('count'),
  notice: document.getElementById('notice'),
  menu: document.querySelector('.menu'),
  importFile: document.getElementById('import-file'),
  selectMode: document.getElementById('select-mode'),
  bulk: document.getElementById('bulk'),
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
  const visibleIds = new Set(items.map((item) => item.id));
  for (const id of state.selected) if (!visibleIds.has(id)) state.selected.delete(id);
  document.body.classList.toggle('selecting', state.selecting);
  els.list.replaceChildren(...items.map(renderItem));
  renderBulk();
  els.empty.hidden = items.length > 0;
  const inbox = state.items.filter((item) => item.status === 'inbox').length;
  els.count.textContent = `${inbox} in inbox · ${state.items.length} total`;
}

// Saved content comes from arbitrary pages: build nodes with textContent only.
function renderItem(item) {
  const selected = state.selecting && state.selected.has(item.id);
  const li = el('li', { className: `item ${item.status}${selected ? ' selected' : ''}` });
  li.dataset.id = item.id;

  const meta = el('div', { className: 'meta' });
  if (state.selecting) {
    const box = el('input', { type: 'checkbox', className: 'select', checked: selected });
    box.setAttribute('aria-label', `Select "${item.title}"`);
    meta.append(box);
  }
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
    item.status === 'done' ? iconButton('toggle', 'inbox', 'Move to inbox') : iconButton('toggle', 'done', 'Mark done'),
    iconButton('copy', 'copy', 'Copy'),
    iconButton('delete', 'delete', 'Delete'),
  );
  if (!state.selecting) li.append(actions);
  return li;
}

function iconButton(action, icon, label) {
  const button = el('button', { type: 'button', className: 'icon', title: label, dataset: { action } });
  button.setAttribute('aria-label', label);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[icon]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  button.append(svg);
  return button;
}

// The bar shown in select mode: select all, actions on the selected items, and an inline delete confirmation.
function renderBulk() {
  els.selectMode.setAttribute('aria-pressed', String(state.selecting));
  els.bulk.hidden = !state.selecting;
  if (!state.selecting) return;

  const count = state.selected.size;
  const visible = visibleItems();
  if (state.confirmBulkDelete && count > 0) {
    const cancel = el('button', { type: 'button', className: 'text', textContent: 'Cancel', dataset: { bulk: 'cancel-delete' } });
    els.bulk.replaceChildren(
      el('label', { textContent: `Delete ${count} item${count === 1 ? '' : 's'}?` }),
      el('button', { type: 'button', className: 'text danger', textContent: 'Delete', dataset: { bulk: 'confirm-delete' } }),
      cancel,
    );
    cancel.focus();
    return;
  }
  state.confirmBulkDelete = false;

  const all = el('input', { type: 'checkbox', id: 'select-all', checked: count > 0 && count === visible.length });
  all.indeterminate = count > 0 && count < visible.length;
  all.disabled = visible.length === 0;
  const label = el('label');
  label.append(all, `${count} selected`);

  const allDone = count > 0 && visible.filter((item) => state.selected.has(item.id)).every((item) => item.status === 'done');
  const toggle = allDone ? iconButton('', 'inbox', 'Move to inbox') : iconButton('', 'done', 'Mark done');
  toggle.dataset.bulk = allDone ? 'inbox' : 'done';
  const remove = iconButton('', 'delete', 'Delete');
  remove.dataset.bulk = 'delete';
  for (const button of [toggle, remove]) {
    delete button.dataset.action;
    button.disabled = count === 0;
  }
  els.bulk.replaceChildren(
    label,
    toggle,
    remove,
    el('button', { type: 'button', className: 'text', textContent: 'Cancel', dataset: { bulk: 'exit' } }),
  );
}

function setSelecting(on) {
  state.selecting = on;
  state.selected.clear();
  state.confirmBulkDelete = false;
  render();
}

// Replaces the item's action buttons with an inline confirmation.
function confirmDelete(li) {
  const row = el('div', { className: 'confirm' });
  const cancel = el('button', { type: 'button', textContent: 'Cancel', dataset: { action: 'cancel-delete' } });
  row.append(
    el('span', { textContent: 'Delete this item?' }),
    el('button', { type: 'button', className: 'danger', textContent: 'Delete', dataset: { action: 'confirm-delete' } }),
    cancel,
  );
  li.querySelector('.actions').replaceWith(row);
  cancel.focus();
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
  if (state.selecting) {
    // In select mode a click anywhere on an item, except a link, toggles it.
    const li = event.target.closest('.item');
    if (!li || event.target.closest('a')) return;
    const { id } = li.dataset;
    if (state.selected.has(id)) state.selected.delete(id);
    else state.selected.add(id);
    state.confirmBulkDelete = false;
    render();
    return;
  }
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
      confirmDelete(button.closest('.item'));
      break;
    case 'confirm-delete':
      await deleteItem(id);
      break;
    case 'cancel-delete':
      render();
      break;
  }
});

els.selectMode.addEventListener('click', () => setSelecting(!state.selecting));

// Escape backs out one step: a pending delete confirmation first, then select mode.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (event.target === els.search && els.search.value) return; // the search box clears itself
  if (state.confirmBulkDelete) {
    state.confirmBulkDelete = false;
    renderBulk();
  } else if (els.list.querySelector('.confirm')) {
    render();
  } else if (state.selecting) {
    setSelecting(false);
  }
});

els.bulk.addEventListener('click', async (event) => {
  if (event.target.id === 'select-all') {
    if (event.target.checked) for (const item of visibleItems()) state.selected.add(item.id);
    else state.selected.clear();
    render();
    return;
  }
  const button = event.target.closest('button[data-bulk]');
  if (!button) return;
  const ids = [...state.selected];

  switch (button.dataset.bulk) {
    case 'done':
    case 'inbox': {
      const status = button.dataset.bulk;
      const changed = (await listItems()).filter((item) => state.selected.has(item.id)).map((item) => ({ ...item, status }));
      setSelecting(false);
      await putItems(changed);
      notify(`${changed.length} item${changed.length === 1 ? '' : 's'} ${status === 'done' ? 'marked done' : 'moved to inbox'}.`);
      break;
    }
    case 'delete':
      state.confirmBulkDelete = true;
      renderBulk();
      break;
    case 'confirm-delete':
      setSelecting(false);
      await deleteItems(ids);
      notify(`${ids.length} item${ids.length === 1 ? '' : 's'} deleted.`);
      break;
    case 'cancel-delete':
      state.confirmBulkDelete = false;
      renderBulk();
      break;
    case 'exit':
      setSelecting(false);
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
