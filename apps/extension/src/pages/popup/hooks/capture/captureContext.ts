// Shared inputs and timeouts for the popup capture action groups.
import type useSettingsStore from '../../../../store/settingsStore';
import type useUIStore from '../../../../store/uiStore';
import type { LaqtaErrorCode } from '@/types/errors';

type SettingsState = ReturnType<typeof useSettingsStore.getState>;
type UIState = ReturnType<typeof useUIStore.getState>;

export interface CaptureContext {
  settings: SettingsState['settings'];
  getQualityPreset: SettingsState['getQualityPreset'];
  ui: UIState['ui'];
  setIsCapturing: UIState['setIsCapturing'];
  showToast: UIState['showToast'];
  reportError: (error: unknown, fallbackMessage: string, fallbackCode?: LaqtaErrorCode) => void;
}

export const CAPTURE_TIMEOUT_MS = 120000;
export const FULL_PAGE_TIMEOUT_MS = 180000;
export const SELECTION_TIMEOUT_MS = 180000;
export const QUICK_TIMEOUT_MS = 20000;

/**
 * Clipboard writes need the page to hold focus, which the open popup steals. Send the
 * message, then close the popup without waiting; the background reports the outcome
 * as an on-page toast (the response channel is gone once the popup closes).
 */
export const dispatchAndClosePopup = async (message: unknown): Promise<void> => {
  try {
    void Promise.resolve(chrome.runtime.sendMessage(message)).catch(() => undefined);
  } catch (error) {
    console.error('Failed to dispatch capture message:', error);
  }
  // Give the runtime a tick to deliver the message before the popup is torn down.
  await new Promise<void>((resolve) => setTimeout(resolve, 50));
  window.close();
};
