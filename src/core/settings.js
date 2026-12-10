// Settings stored under one key in chrome.storage.local (never sync: it holds the Notion token).

const KEY = 'settings';

export const DEFAULT_SETTINGS = {
  notion: { enabled: false, token: '', databaseId: '' },
};

export async function getSettings() {
  const { [KEY]: stored } = await chrome.storage.local.get(KEY);
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    notion: { ...DEFAULT_SETTINGS.notion, ...stored?.notion },
  };
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({ [KEY]: settings });
}
