import { ContentMessageType } from '@/shared/messageTypes';
import { buildCaptureFilename } from './capture/filename';
import {
  appendScreenshotToCombiner,
  cleanupScreenshotCombiner,
  finalizeScreenshotCombiner,
  initializeScreenshotCombiner,
} from './capture/stitching';
import { downloadImage } from './capture/delivery';
import { getCapturePageMetadata } from './capture/pageMetadata';
import { checkCancellation } from './operations';
import { delay } from './device';
import { captureVisibleTabImage, getWindowId } from './capture/visibleTab';
import { getOutputActionMessage } from '@/shared/outputMessages';
import { showToastOnPage } from './notifications';
import { sendTabMessageWithTimeout } from '@/shared/messaging';
import { MAX_NATIVE_STITCH_HEIGHT, MAX_NATIVE_STITCH_PIXELS } from '@/shared/canvasLimits';
import {
  NATIVE_SCROLLBAR_HIDE_SETTLE_MS,
  NATIVE_SCROLL_SETTLE_MS,
  STITCH_SCROLL_STEP_RATIO,
} from '@/shared/captureTiming';
import { computeTileCropBox, type TileCropBox } from './capture/scrollbarCrop';
import type { CaptureOptions } from '@/types/messages';
import type { FullPageCapturePreflightResult, FullPageCaptureWarning } from '@/types/capture';
import type { ConvertedElement } from '@/types/background';

interface PageMetrics {
  viewportHeight: number;
  viewportWidth: number;
  clientWidth: number;
  clientHeight: number;
  totalHeight: number;
  scrollX: number;
  scrollY: number;
  devicePixelRatio: number;
}

interface NativeFullPageResult {
  filename: string;
  screenshotCount: number;
  totalHeight: number;
  viewportHeight: number;
  viewportWidth: number;
  combined: true;
  method: 'native';
}

interface NativeFullPageWarningResult {
  warning: FullPageCaptureWarning;
}

export type NativeFullPageCaptureResult =
  NativeFullPageResult | NativeFullPageWarningResult | FullPageCapturePreflightResult;

const executeInTab = async <T>(tabId: number, func: () => T): Promise<T> => {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func,
  });
  return result.result as T;
};

const getPageMetrics = async (tabId: number): Promise<PageMetrics> =>
  executeInTab(tabId, () => {
    const body = document.body;
    const html = document.documentElement;
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const clientWidth = html.clientWidth;
    const clientHeight = html.clientHeight;
    const totalHeight = Math.max(
      body.scrollHeight,
      body.offsetHeight,
      body.clientHeight,
      html.scrollHeight,
      html.offsetHeight,
      html.clientHeight
    );

    return {
      viewportHeight,
      viewportWidth,
      clientWidth,
      clientHeight,
      totalHeight,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      devicePixelRatio: window.devicePixelRatio || 1,
    };
  });

const scrollTabTo = async (tabId: number, scrollY: number, scrollX = 0): Promise<void> => {
  await chrome.scripting.executeScript({
    target: { tabId },
    args: [scrollX, scrollY],
    func: (x: number, y: number) => {
      window.scrollTo(x, y);
    },
  });
};

// Hides scrollbars (classic and overlay) without disabling scrolling.
const HIDE_SCROLLBARS_CSS =
  '/* laqta-hide-scrollbars */ html, body { scrollbar-width: none !important; } ' +
  'html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }';

const decodeImageSize = async (
  base64: string,
  format: string
): Promise<{ width: number; height: number }> => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const bitmap = await createImageBitmap(new Blob([bytes], { type: `image/${format}` }));
  try {
    return { width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
};

const buildFullPageWarning = (
  totalHeight: number,
  estimatedWidth: number,
  estimatedHeight: number,
  captureScale: number
): FullPageCaptureWarning => ({
  kind: 'full-page-warning',
  totalHeight,
  estimatedWidth,
  estimatedHeight,
  estimatedMegapixels: Number(((estimatedWidth * estimatedHeight) / 1_000_000).toFixed(1)),
  captureScale: Number(captureScale.toFixed(2)),
});

export const captureFullPageNativeAndDownload = async (
  tabId: number,
  options: CaptureOptions = {}
): Promise<NativeFullPageCaptureResult> => {
  const windowId = await getWindowId(tabId);
  let convertedElements: ConvertedElement[] | null = null;
  let convertRequested = false;
  let combinerInitialized = false;
  let originalScroll: { x: number; y: number } | null = null;
  let scrollbarsHidden = false;

  try {
    try {
      // Set first: a failed or timed-out insert may still have applied, so always remove.
      scrollbarsHidden = true;
      await chrome.scripting.insertCSS({ target: { tabId }, css: HIDE_SCROLLBARS_CSS });
      // Hiding scrollbars changes the layout width, so let it reflow before measuring.
      await delay(NATIVE_SCROLLBAR_HIDE_SETTLE_MS);
    } catch (error) {
      console.warn('Could not hide scrollbars for native capture:', (error as Error).message);
    }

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
      if (convertResponse?.ok) {
        convertedElements = convertResponse.result ?? null;
      }
    } catch (error) {
      console.warn(
        'Content script not available for sticky element conversion:',
        (error as Error).message
      );
    }

    const initialMetrics = await getPageMetrics(tabId);
    originalScroll = { x: initialMetrics.scrollX || 0, y: initialMetrics.scrollY || 0 };

    await scrollTabTo(tabId, 0);
    await delay(Math.max(NATIVE_SCROLL_SETTLE_MS, options.delayMs || 0));

    const metrics = await getPageMetrics(tabId);
    const innerWidth = metrics.viewportWidth || 1920;
    const innerHeight = metrics.viewportHeight || 1080;
    // A gutter that survives the hide style (nested scroller, forced overflow: scroll) is
    // measured here and cropped from every tile below.
    const viewportWidth =
      metrics.clientWidth > 0 && metrics.clientWidth < innerWidth
        ? metrics.clientWidth
        : innerWidth;
    const viewportHeight =
      metrics.clientHeight > 0 && metrics.clientHeight < innerHeight
        ? metrics.clientHeight
        : innerHeight;
    let cropBox: TileCropBox | null = null;
    let cropResolved = false;
    const totalHeight = metrics.totalHeight || viewportHeight;
    const devicePixelRatio = metrics.devicePixelRatio || 1;
    const estimatedWidth = Math.max(1, Math.round(viewportWidth * devicePixelRatio));
    const estimatedHeight = Math.max(1, Math.round(totalHeight * devicePixelRatio));

    if (
      (totalHeight > MAX_NATIVE_STITCH_HEIGHT ||
        estimatedWidth * estimatedHeight > MAX_NATIVE_STITCH_PIXELS) &&
      !options.forceProceed
    ) {
      return {
        warning: buildFullPageWarning(
          totalHeight,
          estimatedWidth,
          estimatedHeight,
          devicePixelRatio
        ),
      };
    }

    if (options.preflightOnly) {
      return { preflight: 'clear' };
    }

    const scrollStep = Math.max(1, Math.floor(viewportHeight * STITCH_SCROLL_STEP_RATIO));
    const totalSteps = Math.max(1, Math.ceil(totalHeight / scrollStep));
    let currentScrollY = 0;
    let screenshotCount = 0;

    for (let step = 0; step < totalSteps; step += 1) {
      checkCancellation(tabId);

      if (step > 0) {
        await scrollTabTo(tabId, currentScrollY);
        await delay(NATIVE_SCROLL_SETTLE_MS);
      }

      // Use where the page actually landed, not where we asked it to go.
      const landedScrollY = (await getPageMetrics(tabId)).scrollY;
      const actualScrollY =
        Number.isFinite(landedScrollY) && landedScrollY >= 0 ? landedScrollY : currentScrollY;

      const base64 = await captureVisibleTabImage(windowId, tabId, options);

      if (!combinerInitialized) {
        if (!cropResolved) {
          cropResolved = true;
          if (viewportWidth < innerWidth || viewportHeight < innerHeight) {
            try {
              const size = await decodeImageSize(base64, options.imageFormat || 'png');
              cropBox = computeTileCropBox(
                {
                  innerWidth,
                  innerHeight,
                  clientWidth: viewportWidth,
                  clientHeight: viewportHeight,
                },
                size.width,
                size.height
              );
            } catch (cropError) {
              console.warn('Could not measure tile for scrollbar crop:', cropError);
            }
          }
        }
        await initializeScreenshotCombiner(tabId, base64, {
          totalHeight,
          viewportWidth,
          viewportHeight,
          imageFormat: options.imageFormat || 'png',
          ...(cropBox ? { crop: cropBox } : {}),
        });
        combinerInitialized = true;
      } else {
        await appendScreenshotToCombiner(tabId, {
          base64,
          scrollY: actualScrollY,
        });
      }

      screenshotCount += 1;
      if (step < totalSteps - 1) {
        currentScrollY = Math.min(currentScrollY + scrollStep, totalHeight - viewportHeight);
      }
    }

    checkCancellation(tabId);

    const combinedImage = await finalizeScreenshotCombiner(tabId, options.imageFormat || 'png');
    combinerInitialized = false;

    const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);
    const { filename, mime } = buildCaptureFilename({
      kind: 'fullpage-standard',
      title: filenameTitle,
      options,
    });

    const outputAction = options.outputAction || 'download';
    await downloadImage(combinedImage, filename, mime, {
      outputAction,
      tabId,
      width: viewportWidth,
      height: totalHeight,
      captureScale: devicePixelRatio,
      ...downloadMetadata,
    });

    await showToastOnPage(tabId, {
      message: getOutputActionMessage('Full page capture', outputAction),
      variant: 'success',
      duration: 3200,
    });

    return {
      filename,
      screenshotCount,
      totalHeight,
      viewportHeight,
      viewportWidth,
      combined: true,
      method: 'native',
    };
  } finally {
    if (combinerInitialized) {
      try {
        await cleanupScreenshotCombiner(tabId);
      } catch (cleanupError) {
        console.warn('Could not clean up native full-page capture:', cleanupError);
      }
    }

    // Remove the style before restoring scroll so the old position is not clamped by the
    // narrower layout. A closed tab must not throw out of finally.
    if (scrollbarsHidden) {
      try {
        await chrome.scripting.removeCSS({ target: { tabId }, css: HIDE_SCROLLBARS_CSS });
      } catch (cssError) {
        console.warn('Could not remove scrollbar-hiding style:', (cssError as Error).message);
      }
    }

    // Always restore, including 0: the capture leaves the page scrolled to the bottom.
    if (originalScroll) {
      try {
        await scrollTabTo(tabId, originalScroll.y, originalScroll.x);
      } catch (scrollError) {
        console.warn('Could not restore scroll position after native capture:', scrollError);
      }
    }

    if (convertRequested) {
      try {
        await sendTabMessageWithTimeout(
          tabId,
          { type: ContentMessageType.RestoreStickyElements, convertedElements },
          { timeoutMs: 6000, source: 'background' }
        );
      } catch (restoreError) {
        console.warn('Could not restore converted elements:', (restoreError as Error).message);
      }
    }
  }
};
