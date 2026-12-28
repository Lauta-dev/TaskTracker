import { DEFAULT_PREFS, DEFAULT_SETTINGS, STORAGE_KEYS } from './constants.js';

function localStore() {
  const area = globalThis.browser?.storage?.local || globalThis.chrome?.storage?.local;
  if (!area) throw new Error('La API de almacenamiento de la extensión no está disponible.');
  return area;
}

export async function getSettings() {
  try {
    const data = await localStore().get(STORAGE_KEYS.settings);
    const saved = data?.[STORAGE_KEYS.settings] || {};
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      baseUrl: String(saved.baseUrl || DEFAULT_SETTINGS.baseUrl),
      apiKey: String(saved.apiKey || ''),
      username: String(saved.username || ''),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function isConfigured(settings) {
  return Boolean(String(settings?.baseUrl ?? '').trim() && String(settings?.apiKey ?? '').trim());
}

export async function saveSettings(settings) {
  const clean = {
    baseUrl: String(settings.baseUrl ?? DEFAULT_SETTINGS.baseUrl).trim(),
    apiKey: String(settings.apiKey ?? '').trim(),
    username: String(settings.username ?? '').trim(),
  };
  await localStore().set({ [STORAGE_KEYS.settings]: clean });
  return clean;
}

export async function clearSettings() {
  await localStore().remove(STORAGE_KEYS.settings);
  return { ...DEFAULT_SETTINGS };
}

export async function getPrefs() {
  try {
    const data = await localStore().get(STORAGE_KEYS.prefs);
    const saved = data?.[STORAGE_KEYS.prefs] || {};
    return {
      ...DEFAULT_PREFS,
      ...saved,
      lastUsed: {
        ...DEFAULT_PREFS.lastUsed,
        ...(saved.lastUsed || {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_PREFS,
      lastUsed: { ...DEFAULT_PREFS.lastUsed },
    };
  }
}

export async function savePrefs(patch) {
  const current = await getPrefs();
  const next = {
    ...current,
    ...patch,
    lastUsed: {
      ...current.lastUsed,
      ...(patch?.lastUsed || {}),
    },
  };
  await localStore().set({ [STORAGE_KEYS.prefs]: next });
  return next;
}

export function onStorageChanged(callback) {
  const onChanged = globalThis.browser?.storage?.onChanged;
  if (!onChanged) return () => {};
  const listener = (changes, areaName) => {
    if (areaName === 'local') callback(changes);
  };
  onChanged.addListener(listener);
  return () => onChanged.removeListener(listener);
}
