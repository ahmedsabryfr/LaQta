import { normalizeSettingsEnvelope, type StoredSettingsEnvelope } from './schema';
import { SETTINGS_STORAGE_KEY } from './storageKey';

export const readSettingsEnvelope = async (): Promise<StoredSettingsEnvelope> => {
  const result = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  return normalizeSettingsEnvelope(result[SETTINGS_STORAGE_KEY]);
};

export const writeSettingsEnvelope = async (envelope: StoredSettingsEnvelope): Promise<void> => {
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: envelope });
};

export const subscribeToSettingsEnvelope = (
  callback: (envelope: StoredSettingsEnvelope) => void
): (() => void) => {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
    if (areaName !== 'local' || !(SETTINGS_STORAGE_KEY in changes)) return;
    callback(normalizeSettingsEnvelope(changes[SETTINGS_STORAGE_KEY]?.newValue));
  };

  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
};
