import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { ContentMessageType } from '@/shared/messageTypes';
import { normalizeFormat } from '@/shared/filenameBuilder';
import {
  appendScreenshotToCombiner,
  cleanupScreenshotCombiner,
  finalizeScreenshotCombiner,
  initializeScreenshotCombiner,
} from './capture/stitching';
import {
  delay,
  evalInPage,
  readScrollPosition,
  restoreScrollPosition,
  sendDebuggerCommand,
  setDeviceMetrics,
} from './device';
import { checkCancellation } from './operations';
import { readPageHeight, readPageMetric } from './pageMetrics';
import { sendTabMessageWithTimeout } from '@/shared/messaging';
import { resolveActualFullPageScale, resolveAdaptiveFullPageScale } from '@/shared/quality';
import {
  MAX_CANVAS_SIDE,
  MAX_STITCH_OUTPUT_DIMENSION,
  MAX_STITCH_OUTPUT_PIXELS,
} from '@/shared/canvasLimits';
import {
  DEFAULT_CAPTURE_HEIGHT_MULTIPLIER,
  STITCH_SCROLL_STEP_RATIO,
} from '@/shared/captureTiming';
import type { CaptureOptions } from '@/types/messages';
import type { FullPageCapturePreflightResult, FullPageCaptureWarning } from '@/types/capture';
import type { ChromeDebuggerTarget, ConvertedElement } from '@/types/background';

interface PageMetrics {
  viewportHeight: number;
  viewportWidth: number;
  totalHeight: number;
}

interface SequentialCaptureResult {
  combinedImage: Blob | string;
  screenshotCount: number;
  totalHeight: number;
  viewportHeight: number;
  viewportWidth: number;
  captureScale: number;
  preferredCaptureScale: number;
  outputWidth: number;
  outputHeight: number;
  totalSteps: number;
}

export interface SequentialCaptureWarningResult {
  warning: FullPageCaptureWarning;
}

export type SequentialCaptureOutcome =
  SequentialCaptureResult | SequentialCaptureWarningResult | FullPageCapturePreflightResult;

const buildFullPageWarning = (
  totalHeight: number,
  estimatedWidth: number,
  estimatedHeight: number,
  captureScale: number,
  preferredCaptureScale: number,
  wasScaleAdjusted: boolean
): FullPageCaptureWarning => ({
  kind: 'full-page-warning',
  totalHeight,
  estimatedWidth,
  estimatedHeight,
  estimatedMegapixels: Number(((estimatedWidth * estimatedHeight) / 1_000_000).toFixed(1)),
  captureScale: Number(captureScale.toFixed(2)),
  preferredCaptureScale: Number(preferredCaptureScale.toFixed(2)),
  wasScaleAdjusted,
});

export const performSequentialCapture = async (
  target: ChromeDebuggerTarget,
  tabId: number,
  options: CaptureOptions = {},
  CAPTURE_HEIGHT_MULTIPLIER = DEFAULT_CAPTURE_HEIGHT_MULTIPLIER
): Promise<SequentialCaptureOutcome> => {
  let convertedElements: ConvertedElement[] | null = null;
  let convertRequested = false;
  let screenshotCount = 0;
  let combinerInitialized = false;
  const originalScroll = await readScrollPosition(target);

  try {
    await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', {
      hidden: true,
    });

    try {
      // Even if this times out the content script may still have converted, so always restore.
      convertRequested = true;
      const convertResponse = await sendTabMessageWithTimeout<{
        ok: boolean;
        result?: ConvertedElement[];
      }>(
        tabId,
        { type: ContentMessageType.ConvertStickyElements },
        { timeoutMs: 8000, source: 'background' }
      );
      if (convertResponse && convertResponse.ok) {
        convertedElements = convertResponse.result ?? null;
      }
    } catch (e) {
      console.warn(
        'Content script not available for sticky element conversion:',
        (e as Error).message
      );
    }

    await evalInPage(target, 'window.scrollTo(0, 0)');
    await delay(options.delayMs || 500);

    const pageMetrics = (await evalInPage(
      target,
      `
      (function() {
        const body = document.body;
        const html = document.documentElement;
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        const totalHeight = Math.max(
          body.scrollHeight, body.offsetHeight, body.clientHeight,
          html.scrollHeight, html.offsetHeight, html.clientHeight
        );
        return { viewportHeight, viewportWidth, totalHeight };
      })()
    `
    )) as PageMetrics;

    const originalViewportHeight = readPageMetric(pageMetrics?.viewportHeight, 'viewportHeight');
    const viewportWidth = readPageMetric(pageMetrics?.viewportWidth, 'viewportWidth');
    let totalHeight = readPageHeight(pageMetrics?.totalHeight, 'totalHeight');

    const preferredCaptureScale = resolveActualFullPageScale(options);
    const adaptiveScale = resolveAdaptiveFullPageScale({
      viewportWidth,
      totalHeight,
      preferredScale: preferredCaptureScale,
    });
    const captureScale = adaptiveScale.scale;

    const captureHeight = Math.max(
      1,
      Math.min(
        Math.floor(originalViewportHeight * CAPTURE_HEIGHT_MULTIPLIER),
        totalHeight,
        // Each tile (captureHeight * scale device pixels) must fit in one screenshot.
        Math.floor(MAX_CANVAS_SIDE / captureScale)
      )
    );

    const scrollStep = Math.max(1, Math.floor(captureHeight * STITCH_SCROLL_STEP_RATIO));
    let totalSteps = Math.ceil(totalHeight / scrollStep);

    const estimatedWidth = adaptiveScale.outputWidth;
    const estimatedHeight = adaptiveScale.outputHeight;

    if (
      (estimatedWidth > MAX_STITCH_OUTPUT_DIMENSION ||
        estimatedHeight > MAX_STITCH_OUTPUT_DIMENSION ||
        estimatedWidth * estimatedHeight > MAX_STITCH_OUTPUT_PIXELS) &&
      !options.forceProceed
    ) {
      return {
        warning: buildFullPageWarning(
          totalHeight,
          estimatedWidth,
          estimatedHeight,
          captureScale,
          adaptiveScale.preferredScale,
          adaptiveScale.wasAdjusted
        ),
      };
    }

    if (options.preflightOnly) {
      return { preflight: 'clear' };
    }

    await setDeviceMetrics(target, {
      width: viewportWidth,
      height: captureHeight,
      scale: captureScale,
      mobile: false,
    });

    const settleDelay = options.delayMs || 500;
    await delay(settleDelay);

    // Emulating a different viewport height can reflow the page (vh units,
    // sticky headers), so re-measure the document height now that it applies.
    const emulatedHeight = await evalInPage(
      target,
      `Math.max(
        document.body.scrollHeight, document.body.offsetHeight, document.body.clientHeight,
        document.documentElement.scrollHeight, document.documentElement.offsetHeight, document.documentElement.clientHeight
      )`
    );
    totalHeight = readPageHeight(emulatedHeight, 'totalHeight');
    totalSteps = Math.ceil(totalHeight / scrollStep);

    let currentScrollY = 0;
    for (let step = 0; step < totalSteps; step++) {
      checkCancellation(tabId);
      await evalInPage(target, `window.scrollTo(0, ${currentScrollY})`);
      await delay(settleDelay);

      // Use where the page actually landed, not where we asked it to go.
      const reportedScrollY = Number(await evalInPage(target, 'window.scrollY'));
      const actualScrollY =
        Number.isFinite(reportedScrollY) && reportedScrollY >= 0 ? reportedScrollY : currentScrollY;

      const { data } = (await sendDebuggerCommand(target, 'Page.captureScreenshot', {
        format: normalizeFormat(options.imageFormat || 'png'),
        quality: options.imageQuality || DEFAULT_IMAGE_QUALITY,
        fromSurface: true,
        captureBeyondViewport: false,
        optimizeForSpeed: false,
      })) as { data: string };

      if (!combinerInitialized) {
        await initializeScreenshotCombiner(tabId, data, {
          totalHeight,
          viewportWidth,
          viewportHeight: captureHeight,
          imageFormat: options.imageFormat || 'png',
        });
        combinerInitialized = true;
      } else {
        await appendScreenshotToCombiner(tabId, {
          base64: data,
          scrollY: actualScrollY,
        });
      }

      screenshotCount++;
      checkCancellation(tabId);

      if (step < totalSteps - 1) {
        currentScrollY = Math.max(
          0,
          Math.min(currentScrollY + scrollStep, totalHeight - captureHeight)
        );
      }
    }

    checkCancellation(tabId);

    const combinedImage = await finalizeScreenshotCombiner(tabId, options.imageFormat || 'png');
    combinerInitialized = false;

    return {
      combinedImage,
      screenshotCount,
      totalHeight,
      viewportHeight: captureHeight,
      viewportWidth,
      captureScale: Number(captureScale.toFixed(2)),
      preferredCaptureScale: adaptiveScale.preferredScale,
      outputWidth: estimatedWidth,
      outputHeight: Math.max(1, Math.round(totalHeight * captureScale)),
      totalSteps,
    };
  } finally {
    if (combinerInitialized) {
      try {
        await cleanupScreenshotCombiner(tabId);
      } catch (cleanupError) {
        console.warn('Could not clean up screenshot combiner:', cleanupError);
      }
    }
    if (convertRequested) {
      try {
        await sendTabMessageWithTimeout(
          tabId,
          { type: ContentMessageType.RestoreStickyElements, convertedElements },
          { timeoutMs: 6000, source: 'background' }
        );
      } catch (e) {
        console.warn('Could not restore converted elements:', (e as Error).message);
      }
    }
    await restoreScrollPosition(target, originalScroll);
  }
};
