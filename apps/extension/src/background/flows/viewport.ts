// Current-viewport capture flow (single shot at the live viewport size).

import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { normalizeFormat } from '@/shared/filenameBuilder';
import { computeOutputDimsAndScale } from '../capture/output';
import { downloadImage } from '../capture/delivery';
import { getCapturePageMetadata } from '../capture/pageMetadata';
import { delay, getCurrentViewportMetrics, sendDebuggerCommand } from '../device';
import { withDebuggerSession } from '../debuggerSession';
import { ExtensionError } from '@/errors/laqtaErrors';
import { showToastOnPage } from '../notifications';
import type { CaptureOptions } from '@/types/messages';
import type { ViewportMetrics } from '@/types/background';
import { buildCaptureFilename } from '../capture/filename';

interface CaptureCurrentViewportResult {
  width: number;
  height: number;
  scale: number;
  filename: string;
  viewportMetrics: ViewportMetrics;
  scrollX: number;
  scrollY: number;
}

export const captureCurrentViewport = async (
  tabId: number,
  options: CaptureOptions = {}
): Promise<CaptureCurrentViewportResult> => {
  return withDebuggerSession(tabId, { restoreScroll: false }, async ({ target }) => {
    await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', { hidden: true });
    const viewportMetrics = await getCurrentViewportMetrics(tabId);
    if (!viewportMetrics) {
      throw new ExtensionError({
        code: 'CAPTURE_FAILED',
        userMessage: 'Could not read viewport size.',
        technicalMessage: 'Failed to get viewport metrics',
        severity: 'error',
        retryable: true,
        source: 'background',
        context: { tabId, operation: 'captureCurrentViewport' },
      });
    }

    const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);
    const width = viewportMetrics.width;
    const height = viewportMetrics.height;

    const { outW, outH, scale: latestScale } = computeOutputDimsAndScale(width, height, options);
    if (options.delayMs) await delay(options.delayMs);

    const { data } = (await sendDebuggerCommand(target, 'Page.captureScreenshot', {
      format: normalizeFormat(options.imageFormat || 'jpeg'),
      quality: options.imageQuality || options.quality || DEFAULT_IMAGE_QUALITY,
      fromSurface: true,
      captureBeyondViewport: true,
      optimizeForSpeed: false,
      clip: {
        x: viewportMetrics.scrollX,
        y: viewportMetrics.scrollY,
        width: outW,
        height: outH,
        scale: latestScale,
      },
    })) as { data: string };

    const { filename, mime } = buildCaptureFilename({
      kind: 'viewport',
      title: filenameTitle,
      options,
    });
    const outputAction = options.outputAction || 'download';
    await downloadImage(data, filename, mime, {
      outputAction,
      tabId,
      width: outW,
      height: outH,
      captureScale: latestScale,
      ...downloadMetadata,
    });
    await showToastOnPage(tabId, {
      message:
        outputAction === 'copy'
          ? `Viewport copied (${width}x${height})`
          : outputAction === 'annotate'
            ? `Viewport opened in editor (${width}x${height})`
            : `Viewport saved (${width}x${height})`,
      variant: 'success',
    });

    return {
      width,
      height,
      scale: latestScale,
      filename,
      viewportMetrics,
      scrollX: viewportMetrics.scrollX,
      scrollY: viewportMetrics.scrollY,
    };
  });
};
