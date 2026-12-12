import { DEFAULT_CAPTURE_HEIGHT_MULTIPLIER } from '@/shared/captureTiming';
import { downloadImage } from '../capture/delivery';
import { getCapturePageMetadata } from '../capture/pageMetadata';
import { delay, setDeviceMetrics } from '../device';
import { withDebuggerSession } from '../debuggerSession';
import { performSequentialCapture } from '../sequentialCapture';
import { checkCancellation } from '../operations';
import { showToastOnPage } from '../notifications';
import { incrementScreenshotCount } from '../storage';
import type { CaptureOptions } from '@/types/messages';
import { buildCaptureFilename } from '../capture/filename';
import type { CaptureFullPageWarningResult } from './shared';

export const captureFullPageAll = async (
  tabId: number,
  options: CaptureOptions,
  CAPTURE_HEIGHT_MULTIPLIER = DEFAULT_CAPTURE_HEIGHT_MULTIPLIER
): Promise<void | CaptureFullPageWarningResult> => {
  return withDebuggerSession(tabId, {}, async ({ target }) => {
    const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);
    let capturedCount = 0;

    for (const bp of options.breakpoints || []) {
      const width = Math.max(1, Math.floor(bp.width));
      const height = Math.max(1, Math.floor(bp.height));

      checkCancellation(tabId);
      await setDeviceMetrics(target, { width, height, scale: 1, mobile: false });
      await delay(options.delayMs || 500);

      const result = await performSequentialCapture(
        target,
        tabId,
        options,
        CAPTURE_HEIGHT_MULTIPLIER
      );
      if ('warning' in result) {
        return {
          warning: {
            ...result.warning,
            breakpoint: { width, height },
          },
        };
      }
      // Breakpoint captures never ask for a size check only.
      if ('preflight' in result) return;

      const { filename: finalFilename, mime } = buildCaptureFilename({
        kind: 'fullpage-standard',
        title: filenameTitle,
        options,
        scale: result.captureScale,
        breakpoint: { width, height },
      });

      await downloadImage(result.combinedImage, finalFilename, mime, {
        outputAction: 'download',
        tabId,
        width,
        captureScale: result.captureScale,
        ...downloadMetadata,
      });
      await incrementScreenshotCount();
      capturedCount += 1;
    }

    if (capturedCount > 0) {
      await showToastOnPage(tabId, {
        message: `Saved full-page captures for ${capturedCount} breakpoint${capturedCount > 1 ? 's' : ''}`,
        variant: 'success',
      });
    }
  });
};
