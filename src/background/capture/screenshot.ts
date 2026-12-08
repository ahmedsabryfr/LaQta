// Single-shot CDP screenshots: viewport, rect and full-page capture helpers.

import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { normalizeFormat } from '@/shared/filenameBuilder';
import { delay, getCurrentViewportMetrics, sendDebuggerCommand, setDeviceMetrics } from '../device';
import type { Rect } from '@/types/common';
import type { CaptureOptions } from '@/types/messages';
import type { HighQualityScreenshotOptions, ChromeDebuggerTarget } from '@/types/background';
import { computeOutputDimsAndScale } from './output';

interface ScreenshotCommandOptions {
  format: 'png' | 'jpeg' | 'webp';
  quality: number;
  fromSurface: boolean;
  captureBeyondViewport: boolean;
  optimizeForSpeed: boolean;
  clip?: {
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
  };
}

// Generic high-quality screenshot helper
export const captureScreenshotHighQuality = async (
  target: ChromeDebuggerTarget,
  options: HighQualityScreenshotOptions = {}
): Promise<string> => {
  const {
    width = 1920,
    height = 1080,
    scale = 1,
    quality = DEFAULT_IMAGE_QUALITY,
    clip = null,
    optimizeForSpeed = false,
    imageFormat = 'jpeg',
    captureBeyondViewport = false,
  } = options;

  if (!clip) {
    await setDeviceMetrics(target, {
      width,
      height,
      scale,
      mobile: false,
    });
  }

  if (options.delayMs) await delay(options.delayMs);

  const screenshotOptions: ScreenshotCommandOptions = {
    format: normalizeFormat(imageFormat),
    quality,
    fromSurface: true,
    captureBeyondViewport,
    optimizeForSpeed,
  };

  if (clip) {
    screenshotOptions.clip = {
      x: clip.x || 0,
      y: clip.y || 0,
      width: clip.width || width,
      height: clip.height || height,
      scale: clip.scale || scale,
    };
  }

  const { data } = (await sendDebuggerCommand(
    target,
    'Page.captureScreenshot',
    screenshotOptions
  )) as { data: string };

  return data;
};

export const captureRectAt4k = async (
  target: ChromeDebuggerTarget,
  rect: Rect,
  options: CaptureOptions = {}
): Promise<{ base64: string; width: number; height: number; scale: number }> => {
  const { outW, outH, scale } = computeOutputDimsAndScale(rect.width, rect.height, options);
  let captureBeyondViewport = false;

  if (target.tabId) {
    try {
      const viewport = await getCurrentViewportMetrics(target.tabId);
      if (viewport) {
        const viewportLeft = viewport.scrollX;
        const viewportTop = viewport.scrollY;
        const viewportRight = viewportLeft + viewport.width;
        const viewportBottom = viewportTop + viewport.height;

        captureBeyondViewport =
          rect.x < viewportLeft ||
          rect.y < viewportTop ||
          rect.x + rect.width > viewportRight ||
          rect.y + rect.height > viewportBottom;
      }
    } catch (error) {
      console.warn('Could not read viewport before rect capture:', (error as Error).message);
      captureBeyondViewport = true;
    }
  }

  const data = await captureScreenshotHighQuality(target, {
    quality: options.imageQuality || options.quality || DEFAULT_IMAGE_QUALITY,
    imageFormat: options.imageFormat || 'png',
    captureBeyondViewport,
    clip: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      scale,
    },
    optimizeForSpeed: false,
  });

  return { base64: data, width: outW, height: outH, scale };
};
