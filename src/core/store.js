// Item storage on chrome.storage.local, one key per item.

export const ITEM_PREFIX = 'item:';

const keyOf = (id) => ITEM_PREFIX + id;

export function isItemKey(key) {
  return key.startsWith(ITEM_PREFIX);
}

export async function putItem(item) {
  await chrome.storage.local.set({ [keyOf(item.id)]: item });
}

export async function putItems(items) {
  if (items.length === 0) return;
  await chrome.storage.local.set(Object.fromEntries(items.map((item) => [keyOf(item.id), item])));
}

export async function getItem(id) {
  const key = keyOf(id);
  const result = await chrome.storage.local.get(key);
  return result[key] ?? null;
}

/** Applies `update(item) -> item` to a stored item. Returns the new item, or null if it no longer exists. */
export async function updateItem(id, update) {
  const item = await getItem(id);
  if (!item) return null;
  const next = update(item);
  await putItem(next);
  return next;
}

export async function deleteItem(id) {
  await chrome.storage.local.remove(keyOf(id));
}

export async function deleteItems(ids) {
  if (ids.length === 0) return;
  await chrome.storage.local.remove(ids.map(keyOf));
}

/** All items, newest first. */
export async function listItems() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => isItemKey(key))
    .map(([, item]) => item)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
