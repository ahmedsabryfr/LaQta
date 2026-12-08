// Rate-limited, serialized chrome.tabs.captureVisibleTab with quota retries and visibility checks.

import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { normalizeFormat } from '@/shared/filenameBuilder';
import { ExtensionError } from '@/errors/laqtaErrors';
import { checkCancellation } from '../operations';
import { delay } from '../device';
import type { CaptureOptions } from '@/types/messages';
import type { ImageFormat } from '@/types/common';
import {
  MAX_CAPTURE_VISIBLE_TAB_RETRIES,
  MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS,
} from '@/shared/captureTiming';

let lastCaptureStartTime = 0;
let captureQueue: Promise<void> = Promise.resolve();

const base64FromDataUrl = (dataUrl: string): string => {
  const commaIndex = dataUrl.indexOf(',');
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
};

const isQuotaError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /quota|rate.?limit|too many|throttl/i.test(message);
};

const waitForCaptureSlot = async (): Promise<void> => {
  const elapsed = Date.now() - lastCaptureStartTime;
  if (elapsed < MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS) {
    await delay(MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS - elapsed);
  }
};

export const getWindowId = async (tabId: number): Promise<number> => {
  const tab = await chrome.tabs.get(tabId);
  return tab.windowId ?? chrome.windows.WINDOW_ID_CURRENT;
};

// captureVisibleTab grabs whichever tab is active in the window, so confirm the
// target tab is still the visible one before every tile.
const assertTabStillVisible = async (tabId: number, windowId: number): Promise<void> => {
  let tab: chrome.tabs.Tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (error) {
    throw new ExtensionError({
      code: 'TAB_CLOSED',
      userMessage: 'The tab was closed during capture.',
      technicalMessage: `Tab ${tabId} no longer available: ${(error as Error)?.message || error}`,
      severity: 'error',
      retryable: true,
      source: 'background',
      cause: error,
    });
  }

  if (!tab.active || tab.windowId !== windowId) {
    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage:
        'Capture stopped because you switched tabs or windows. Keep the tab in view and try again.',
      technicalMessage: `Tab ${tabId} is no longer the active tab in window ${windowId} (active=${tab.active}, windowId=${tab.windowId})`,
      severity: 'warning',
      retryable: true,
      source: 'background',
      context: { tabId, windowId },
    });
  }
};

const captureVisibleTabOnce = async (
  windowId: number,
  format: ImageFormat,
  quality: number
): Promise<string> => {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
    format: normalizeFormat(format),
    quality,
  });
  return base64FromDataUrl(dataUrl);
};

export const captureVisibleTabImage = async (
  windowId: number,
  tabId: number,
  options: CaptureOptions
): Promise<string> => {
  const format = normalizeFormat(options.imageFormat || 'png');
  const quality = options.imageQuality ?? DEFAULT_IMAGE_QUALITY;
  let capturedBase64 = '';

  const doCapture = async (): Promise<void> => {
    await waitForCaptureSlot();
    checkCancellation(tabId);
    await assertTabStillVisible(tabId, windowId);

    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_CAPTURE_VISIBLE_TAB_RETRIES; attempt += 1) {
      try {
        lastCaptureStartTime = Date.now();
        capturedBase64 = await captureVisibleTabOnce(windowId, format, quality);
        return;
      } catch (error) {
        lastError = error;
        if (!isQuotaError(error) || attempt === MAX_CAPTURE_VISIBLE_TAB_RETRIES) {
          throw error;
        }
        await delay(MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS * (attempt + 1));
        checkCancellation(tabId);
      }
    }

    throw lastError;
  };

  captureQueue = captureQueue.then(doCapture, doCapture);
  await captureQueue;
  return capturedBase64;
};
