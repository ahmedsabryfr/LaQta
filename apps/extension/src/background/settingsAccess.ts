// Reads user settings from chrome.storage for background code (service worker has no store).

import { DEFAULT_FRAME_EXPORT_SETTINGS, type FrameExportSettings } from '@/types/settings';
import { readSettingsEnvelope } from '@/shared/settings/storage';

/**
 * Retrieves and normalizes Framed Export settings from chrome.storage.local.
 * Required in background worker as it cannot directly access React/Zustand store state.
 */
export const getFrameExportSettings = async (): Promise<FrameExportSettings> => {
  try {
    const envelope = await readSettingsEnvelope();
    return envelope.state.settings.frameExportSettings;
  } catch (error) {
    console.warn('Could not load frame settings, using defaults:', error);
    return DEFAULT_FRAME_EXPORT_SETTINGS;
  }
};
