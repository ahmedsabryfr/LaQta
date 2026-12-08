// Breakpoint flow: capture the viewport at each configured width/height and download.

import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { ContentMessageType } from '@/shared/messageTypes';
import { captureScreenshotHighQuality } from '../capture/screenshot';
import { computeOutputDimsAndScale } from '../capture/output';
import { BREAKPOINT_RESCALE_SETTLE_MS } from '@/shared/captureTiming';
import { downloadImage } from '../capture/delivery';
import { getCapturePageMetadata } from '../capture/pageMetadata';
import { delay, setDeviceMetrics } from '../device';
import { withDebuggerSession } from '../debuggerSession';
import { sendTabMessageWithTimeout } from '@/shared/messaging';
import { checkCancellation } from '../operations';
import { showToastOnPage } from '../notifications';
import { incrementScreenshotCount } from '../storage';
import type { CaptureOptions } from '@/types/messages';
import type { ChromeDebuggerTarget, VisibleElement } from '@/types/background';
import { buildCaptureFilename } from '../capture/filename';

interface VisibleElementsData {
  elements?: VisibleElement[];
  originalScrollY?: number;
}

export const captureAtViewportWithElementTracking = async (
  target: ChromeDebuggerTarget,
  _windowId: number | null,
  width: number,
  height: number,
  options: CaptureOptions,
  tabId: number,
  visibleElementsData: VisibleElementsData | null
): Promise<{ base64: string; scale: number }> => {
  await setDeviceMetrics(target, { width, height });
  await delay(100);

  if (
    visibleElementsData &&
    visibleElementsData.elements &&
    visibleElementsData.elements.length > 0
  ) {
    try {
      await sendTabMessageWithTimeout(
        tabId,
        {
          type: ContentMessageType.ScrollToFirstVisible,
          elements: visibleElementsData,
        },
        { timeoutMs: 6000, source: 'background' }
      );
    } catch (e) {
      console.warn('Could not scroll to tracked element:', (e as Error).message);
    }
  }

  if (options.delayMs) await delay(options.delayMs);
  const { scale } = computeOutputDimsAndScale(width, height, options, 'breakpoint');
  const base64 = await captureScreenshotHighQuality(target, {
    width,
    height,
    scale: scale || 1,
    quality: options.imageQuality || options.quality || DEFAULT_IMAGE_QUALITY,
    delayMs: BREAKPOINT_RESCALE_SETTLE_MS,
    optimizeForSpeed: false,
    imageFormat: options.imageFormat || 'jpeg',
  });
  return { base64, scale };
};

export const captureAll = async (tabId: number, options: CaptureOptions): Promise<void> => {
  await withDebuggerSession(tabId, {}, async ({ target }) => {
    const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);
    let capturedCount = 0;

    let visibleElementsData: VisibleElementsData | null = null;
    try {
      const elementsResponse = await sendTabMessageWithTimeout<{
        ok: boolean;
        elements?: VisibleElementsData;
      }>(
        tabId,
        {
          type: ContentMessageType.GetVisibleElements,
        },
        { timeoutMs: 6000, source: 'background' }
      );
      if (elementsResponse && elementsResponse.ok) {
        visibleElementsData = elementsResponse.elements ?? null;
      }
    } catch (e) {
      console.warn('Could not capture visible elements:', (e as Error).message);
    }

    for (const bp of options.breakpoints || []) {
      const width = Math.max(1, Math.floor(bp.width));
      const height = Math.max(1, Math.floor(bp.height));
      checkCancellation(tabId);
      const { base64, scale } = await captureAtViewportWithElementTracking(
        target,
        null,
        width,
        height,
        options,
        tabId,
        visibleElementsData
      );
      const { filename, mime } = buildCaptureFilename({
        kind: 'breakpoint',
        title: filenameTitle,
        options,
        breakpoint: { width, height },
      });
      await downloadImage(base64, filename, mime, {
        outputAction: 'download',
        tabId,
        width,
        height,
        captureScale: scale,
        ...downloadMetadata,
      });
      await incrementScreenshotCount();
      capturedCount += 1;
    }

    if (capturedCount > 0) {
      await showToastOnPage(tabId, {
        message: `Captured ${capturedCount} breakpoint${capturedCount > 1 ? 's' : ''}`,
        variant: 'success',
      });
    }
  });
};
