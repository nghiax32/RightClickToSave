// Sends pending items to the enabled sync targets, one request at a time.

import { getSettings } from './settings.js';
import { getItem, listItems, updateItem } from './store.js';
import { getSyncTargets } from '../savers/index.js';

const DELAY_BETWEEN_REQUESTS_MS = 400;

// Serialises sync runs within one service worker lifetime, so an item is never sent twice in parallel.
let chain = Promise.resolve();

function serialise(task) {
  const run = chain.then(task);
  chain = run.catch(() => {});
  return run;
}

/**
 * Syncs one item. Resolves to true if every target succeeded or is still retryable,
 * false if any target failed permanently.
 */
export function syncItemNow(id) {
  return serialise(async () => {
    const targets = getSyncTargets(await getSettings());
    let permanentFailure = false;
    for (const target of targets) {
      const outcome = await syncOne(id, target);
      if (outcome === 'failed') permanentFailure = true;
    }
    return !permanentFailure;
  });
}

/** Syncs every pending item. Stops a target at its first retryable failure (offline, rate limit). */
export function syncPending() {
  return serialise(async () => {
    const targets = getSyncTargets(await getSettings());
    if (targets.length === 0) return;
    const items = (await listItems()).reverse(); // oldest first
    for (const target of targets) {
      for (const item of items) {
        if (item.sync?.[target.name]?.state !== 'pending') continue;
        const outcome = await syncOne(item.id, target);
        if (outcome === 'retry') break;
        await delay(DELAY_BETWEEN_REQUESTS_MS);
      }
    }
  });
}

/** Marks failed items of every enabled target as pending again. Returns the number reset. */
export async function resetFailed() {
  const targets = getSyncTargets(await getSettings()).map((target) => target.name);
  let count = 0;
  for (const item of await listItems()) {
    const failed = targets.filter((name) => item.sync?.[name]?.state === 'failed');
    if (failed.length === 0) continue;
    count += 1;
    await updateItem(item.id, (current) => {
      const sync = { ...current.sync };
      for (const name of failed) sync[name] = { state: 'pending' };
      return { ...current, sync };
    });
  }
  return count;
}

// Returns 'synced', 'retry', 'failed' or 'skipped'.
async function syncOne(id, target) {
  // Re-read: the item may have been synced or deleted since it was queued.
  const item = await getItem(id);
  if (!item || item.sync?.[target.name]?.state !== 'pending') return 'skipped';

  const result = await target.save(item);
  if (result.retryable) {
    console.warn(`Sync to ${target.name} will be retried:`, result.error);
    return 'retry';
  }
  const state = result.ok
    ? { state: 'synced', pageId: result.pageId }
    : { state: 'failed', error: result.error };
  await updateItem(id, (current) => ({ ...current, sync: { ...current.sync, [target.name]: state } }));
  return result.ok ? 'synced' : 'failed';
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
