// Notion sync target: creates one database page per item.

export const NOTION_API = 'https://api.notion.com/v1';
export const NOTION_VERSION = '2022-06-28';
export const NOTION_ORIGIN = 'https://api.notion.com/*';

const RICH_TEXT_MAX = 2000;
const URL_MAX = 2000;
const BLOCKS_MAX = 100;

export const REQUIRED_PROPERTIES = {
  Name: 'title',
  URL: 'url',
  Source: 'url',
  Type: 'select',
  Status: 'select',
  'Saved at': 'date',
};

/** Request body for POST /v1/pages. Pure. */
export function buildPageRequest(item, databaseId) {
  return {
    parent: { database_id: databaseId },
    properties: {
      Name: { title: [{ text: { content: item.title } }] },
      URL: { url: limitUrl(item.url) },
      Source: { url: limitUrl(item.sourceUrl) },
      Type: { select: { name: item.type } },
      Status: { select: { name: 'Inbox' } },
      'Saved at': { date: { start: item.savedAt } },
    },
    children: chunk(item.text ?? '', RICH_TEXT_MAX)
      .slice(0, BLOCKS_MAX)
      .map((content) => ({
        object: 'block',
        type: 'quote',
        quote: { rich_text: [{ type: 'text', text: { content } }] },
      })),
  };
}

/** Accepts a database ID or a Notion database URL, and returns the 32-hex-digit ID, or null. */
export function parseDatabaseId(value) {
  // Matched whole (32 hex digits or dashed UUID), so hex letters at the end of the page name are not included.
  const match = (value ?? '').match(
    /(?<![0-9a-f])([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![0-9a-f])/i,
  );
  return match ? match[1].replace(/-/g, '').toLowerCase() : null;
}

export function createNotionSaver({ token, databaseId }) {
  return {
    name: 'notion',
    async save(item) {
      if (!(await hasPermission())) {
        return { ok: false, retryable: false, error: 'Permission for api.notion.com is not granted. Enable Notion again on the options page.' };
      }
      const result = await request('POST', '/pages', token, buildPageRequest(item, parseDatabaseId(databaseId)));
      return result.ok ? { ok: true, pageId: result.body.id } : result;
    },
  };
}

/** Checks the token, the database access and the database properties. */
export async function testConnection({ token, databaseId }) {
  const id = parseDatabaseId(databaseId);
  if (!token) return { ok: false, error: 'Token is empty.' };
  if (!id) return { ok: false, error: 'Database ID is not valid.' };
  if (!(await hasPermission())) return { ok: false, error: 'Permission for api.notion.com is not granted.' };

  const result = await request('GET', `/databases/${id}`, token);
  if (!result.ok) return result;

  const properties = result.body.properties ?? {};
  const problems = Object.entries(REQUIRED_PROPERTIES)
    .filter(([name, type]) => properties[name]?.type !== type)
    .map(([name, type]) => `"${name}" (${type})`);
  if (problems.length > 0) {
    return { ok: false, error: `Missing or wrong type: ${problems.join(', ')}.` };
  }
  const title = (result.body.title ?? []).map((part) => part.plain_text).join('') || 'Untitled';
  return { ok: true, title };
}

function hasPermission() {
  return chrome.permissions.contains({ origins: [NOTION_ORIGIN] });
}

async function request(method, path, token, body) {
  let response;
  try {
    response = await fetch(NOTION_API + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': NOTION_VERSION,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    return { ok: false, retryable: true, error: `Network error: ${error.message}` };
  }

  const payload = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true, body: payload };
  return {
    ok: false,
    retryable: response.status === 429 || response.status >= 500,
    error: `Notion ${response.status}: ${payload.message ?? response.statusText}`,
  };
}

function limitUrl(url) {
  return url && url.length <= URL_MAX ? url : null;
}

function chunk(text, size) {
  const chars = Array.from(text);
  const parts = [];
  for (let i = 0; i < chars.length; i += size) parts.push(chars.slice(i, i + size).join(''));
  return parts;
}
