// Sync targets enabled in settings. Local storage is not listed: it is the primary store, not a target.

import { createNotionSaver } from './notion.js';

export function getSyncTargets(settings) {
  const targets = [];
  if (settings.notion.enabled) targets.push(createNotionSaver(settings.notion));
  return targets;
}

/** Initial `sync` field for a new item: pending for every enabled target. */
export function initialSyncState(settings) {
  return Object.fromEntries(getSyncTargets(settings).map((target) => [target.name, { state: 'pending' }]));
}
