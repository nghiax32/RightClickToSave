// Builds a SavedItem from context menu data. Pure: no chrome.* calls.

export const TITLE_MAX = 200;

/**
 * @param {{selectionText?: string, linkUrl?: string, srcUrl?: string, mediaType?: string, pageUrl?: string}} info
 * @param {{url?: string, title?: string} | undefined} tab
 * @param {{id?: string, now?: Date, sync?: object}} [options]
 */
export function buildItem(info, tab, options = {}) {
  const text = (info.selectionText ?? '').trim();
  const pageUrl = info.pageUrl || tab?.url || '';
  const pageTitle = tab?.title || pageUrl;

  let type;
  let url;
  let fallbackTitle;
  if (info.linkUrl) {
    type = 'link';
    url = info.linkUrl;
    fallbackTitle = info.linkUrl;
  } else if (info.mediaType === 'image' && info.srcUrl) {
    type = 'image';
    url = info.srcUrl.startsWith('data:') ? null : info.srcUrl;
    fallbackTitle = `Image on ${pageTitle}`;
  } else if (text) {
    type = 'text';
    url = pageUrl;
    fallbackTitle = pageTitle;
  } else {
    type = 'page';
    url = pageUrl;
    fallbackTitle = pageTitle;
  }

  return {
    id: options.id ?? crypto.randomUUID(),
    type,
    title: truncate(oneLine(text) || oneLine(fallbackTitle) || 'Untitled', TITLE_MAX),
    url: url || null,
    text,
    sourceUrl: pageUrl || null,
    sourceTitle: pageTitle || null,
    savedAt: (options.now ?? new Date()).toISOString(),
    status: 'inbox',
    sync: options.sync ?? {},
  };
}

export function oneLine(value) {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

export function truncate(value, max) {
  const chars = Array.from(value);
  return chars.length <= max ? value : chars.slice(0, max - 1).join('') + '…';
}
