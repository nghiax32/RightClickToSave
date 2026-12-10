// Export and import of items. Pure: no chrome.* calls.

export const EXPORT_FORMAT = 'rightclicktosave';
export const EXPORT_VERSION = 1;

const TYPES = new Set(['text', 'link', 'image', 'page']);
const STATUSES = new Set(['inbox', 'done']);

export function toJson(items, now = new Date()) {
  return JSON.stringify(
    { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), items },
    null,
    2,
  );
}

export function toMarkdown(items) {
  const lines = ['# Saved items', ''];
  for (const item of items) {
    const title = escapeMarkdown(item.title);
    lines.push(item.url ? `- [${title}](<${item.url}>)` : `- ${title}`);
    const meta = [item.type, item.status, item.savedAt.slice(0, 10)];
    if (item.sourceUrl) meta.push(`from [${escapeMarkdown(item.sourceTitle || item.sourceUrl)}](<${item.sourceUrl}>)`);
    lines.push(`  - ${meta.join(' · ')}`);
    if (item.text && item.text !== item.title) {
      for (const textLine of item.text.split('\n')) lines.push(`  > ${textLine}`);
    }
  }
  return lines.join('\n') + '\n';
}

/**
 * Parses an export file. Returns { items, skipped }: valid items, and the number of entries rejected.
 * Throws if the file is not an export of this extension.
 */
export function parseImport(jsonText) {
  const data = JSON.parse(jsonText);
  if (data?.format !== EXPORT_FORMAT || !Array.isArray(data.items)) {
    throw new Error('Not a RightClickToSave export file.');
  }
  if (data.version > EXPORT_VERSION) {
    throw new Error(`Export version ${data.version} is newer than this extension supports.`);
  }
  const items = [];
  let skipped = 0;
  for (const raw of data.items) {
    const item = normaliseItem(raw);
    if (item) items.push(item);
    else skipped += 1;
  }
  return { items, skipped };
}

function normaliseItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  if (!TYPES.has(raw.type)) return null;
  if (typeof raw.savedAt !== 'string' || Number.isNaN(Date.parse(raw.savedAt))) return null;
  const str = (value) => (typeof value === 'string' && value ? value : null);
  return {
    id: raw.id,
    type: raw.type,
    title: str(raw.title) ?? 'Untitled',
    url: str(raw.url),
    text: str(raw.text) ?? '',
    sourceUrl: str(raw.sourceUrl),
    sourceTitle: str(raw.sourceTitle),
    savedAt: raw.savedAt,
    status: STATUSES.has(raw.status) ? raw.status : 'inbox',
    // Sync state belongs to the browser that exported the file; imported items are not re-sent.
    sync: {},
  };
}

function escapeMarkdown(value) {
  return value.replace(/([\\[\]])/g, '\\$1');
}
