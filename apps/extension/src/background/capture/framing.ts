// Background frame / watermark composition on OffscreenCanvas (service-worker safe).

import {
  computeFrameDownScale,
  computeFrameRenderLayout,
  renderFrame,
  renderRawWatermark,
} from '@/shared/frameRenderer';
import { getFramedImageExportOptions } from '@/shared/frameTokens';
import type { FrameSizingContext } from '@/shared/frameRenderer';
import type { FrameExportSettings } from '@/types/settings';
import { imageInputToBlob } from './imageData';
import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE, MAX_FRAME_CANVAS_PIXELS } from '@/shared/canvasLimits';

export interface FramedImageResult {
  blob: Blob;
  mime: string;
}

export class OutputTooLargeError extends Error {
  constructor(width: number, height: number) {
    super(`Output ${width}x${height} exceeds the size limit for framing`);
    this.name = 'OutputTooLargeError';
  }
}

// Safety net: framing/watermarking redraws the image on a canvas, so refuse a canvas the
// browser cannot hold. Callers downscale to fit first, so this only trips on degenerate sizes.
export const assertOutputWithinLimits = (width: number, height: number): void => {
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE || width * height > MAX_CANVAS_AREA) {
    throw new OutputTooLargeError(width, height);
  }
};

/**
 * Core engine for wrapping a screenshot in a stylized browser frame in the background.
 * Uses OffscreenCanvas for service worker compatibility.
 */
export const composeFramedImageInBackground = async (
  input: Blob | string,
  sourceMime: string,
  frameSettings: FrameExportSettings,
  targetMime: string,
  metadata?: { pageTitle?: string; domain?: string; url?: string },
  sizingContext?: FrameSizingContext,
  imageQuality?: number
): Promise<FramedImageResult> => {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    throw new Error('Offscreen framing is not supported in this environment');
  }

  const sourceBlob = imageInputToBlob(input, sourceMime);
  const sourceBitmap = await createImageBitmap(sourceBlob);

  try {
    const layout = computeFrameRenderLayout(
      sourceBitmap.width,
      sourceBitmap.height,
      frameSettings,
      sizingContext,
      MAX_FRAME_CANVAS_PIXELS,
      MAX_CANVAS_SIDE
    );
    assertOutputWithinLimits(layout.canvasWidth, layout.canvasHeight);
    const canvas = new OffscreenCanvas(layout.canvasWidth, layout.canvasHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get OffscreenCanvas context');
    }
    renderFrame({
      ctx,
      source: sourceBitmap,
      sourceWidth: sourceBitmap.width,
      sourceHeight: sourceBitmap.height,
      frameSettings,
      sizingContext,
      metadata,
      layout,
    });

    const requestedOutput = getFramedImageExportOptions(targetMime, imageQuality);

    const outputBlob = await canvas.convertToBlob({
      type: requestedOutput.mime,
      quality: requestedOutput.quality,
    });

    const outputMime = outputBlob.type || requestedOutput.mime;

    return { blob: outputBlob, mime: outputMime };
  } finally {
    sourceBitmap.close();
  }
};

export const composeRawWatermarkedImageInBackground = async (
  input: Blob | string,
  sourceMime: string,
  targetMime: string,
  imageQuality?: number
): Promise<FramedImageResult> => {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    throw new Error('Offscreen watermarking is not supported in this environment');
  }

  const sourceBlob = imageInputToBlob(input, sourceMime);
  const sourceBitmap = await createImageBitmap(sourceBlob);

  try {
    // Only the hard canvas limits apply here; downscale just enough to fit them.
    const fitScale = computeFrameDownScale(
      sourceBitmap.width,
      sourceBitmap.height,
      MAX_CANVAS_AREA,
      MAX_CANVAS_SIDE
    );
    const outWidth = Math.max(1, Math.round(sourceBitmap.width * fitScale));
    const outHeight = Math.max(1, Math.round(sourceBitmap.height * fitScale));
    assertOutputWithinLimits(outWidth, outHeight);
    const canvas = new OffscreenCanvas(outWidth, outHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get OffscreenCanvas context');
    }

    ctx.drawImage(sourceBitmap, 0, 0, outWidth, outHeight);
    renderRawWatermark({
      ctx,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
    });

    const requestedOutput = getFramedImageExportOptions(targetMime, imageQuality);
    const outputBlob = await canvas.convertToBlob({
      type: requestedOutput.mime,
      quality: requestedOutput.quality,
    });
    const outputMime = outputBlob.type || requestedOutput.mime;

    return { blob: outputBlob, mime: outputMime };
  } finally {
    sourceBitmap.close();
  }
};
