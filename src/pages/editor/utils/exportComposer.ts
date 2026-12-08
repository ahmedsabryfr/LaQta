import type { FrameExportSettings } from '@/types/settings';
import { getFramedImageExportOptions } from '@/shared/frameTokens';
import { computeFrameRenderLayout, renderFrame, renderRawWatermark } from '@/shared/frameRenderer';
import type { ImagePayload } from '@/types/annotation';
import { canvasToBlob } from './imageSources';
import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE } from '@/shared/canvasLimits';

/** Returns a factor in (0, 1] that makes a width x height canvas fit export limits. */
export const getExportFitScale = (width: number, height: number): number => {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return Math.min(
    1,
    MAX_CANVAS_SIDE / w,
    MAX_CANVAS_SIDE / h,
    Math.sqrt(MAX_CANVAS_AREA / (w * h))
  );
};

interface ComposeFramedExportArgs {
  sourceCanvas: HTMLCanvasElement;
  mime: string;
  frameSettings: FrameExportSettings;
  payload?: ImagePayload | null;
  /**
   * Width of the image the payload's pixel density describes (the stage image, before any
   * export downscale). Lets the frame keep its proportions when `sourceCanvas` is smaller.
   */
  sourceImageWidth?: number;
  /** Configured 0-100 JPEG/WebP quality; defaults to the standard preset quality. */
  imageQuality?: number;
  /** Called when the framed canvas had to be reduced to fit browser limits. */
  onDownscale?: () => void;
}

export interface ComposedExport {
  blob: Blob;
  /** Size of the encoded image, frame included. */
  width: number;
  height: number;
}

/**
 * Image pixels per CSS pixel the frame is sized from: the capture's density, or 1 for images
 * without capture metadata. The canvas frame preview uses the same value.
 */
export const getFrameBaseDensity = (payload?: ImagePayload | null): number =>
  payload?.pixelDensity ?? payload?.captureScale ?? 1;

export const composeFramedExport = async ({
  sourceCanvas,
  mime,
  frameSettings,
  payload,
  sourceImageWidth,
  imageQuality,
  onDownscale,
}: ComposeFramedExportArgs): Promise<ComposedExport> => {
  const output = getFramedImageExportOptions(mime, imageQuality);
  if (!frameSettings.frameEnabled) {
    if (!frameSettings.watermarkEnabled) {
      const blob = await canvasToBlob(sourceCanvas, output.mime, output.quality);
      return { blob, width: sourceCanvas.width, height: sourceCanvas.height };
    }

    const canvas = document.createElement('canvas');
    canvas.width = sourceCanvas.width;
    canvas.height = sourceCanvas.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      throw new Error('Failed to get raw export context');
    }

    ctx.drawImage(sourceCanvas, 0, 0);
    renderRawWatermark({
      ctx,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
    });

    try {
      const blob = await canvasToBlob(canvas, output.mime, output.quality);
      return { blob, width: canvas.width, height: canvas.height };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  // Decoration follows the image's pixel density: the capture's density (known from its CSS
  // size) scaled by however much this canvas was shrunk from the original image. Images
  // without capture metadata count as 1x.
  const baseDensity = getFrameBaseDensity(payload);
  const referenceWidth = sourceImageWidth || sourceCanvas.width;
  const sizingFor = (canvasWidth: number) => ({
    pixelDensity: baseDensity * (canvasWidth / Math.max(1, referenceWidth)),
  });
  let renderSource = sourceCanvas;
  let layout = computeFrameRenderLayout(
    renderSource.width,
    renderSource.height,
    frameSettings,
    sizingFor(renderSource.width)
  );

  // Frame padding can push the canvas past browser limits; shrink the source until it fits.
  let scaledSource: HTMLCanvasElement | null = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const fit = getExportFitScale(layout.canvasWidth, layout.canvasHeight);
    if (fit >= 1) break;
    const factor = fit * 0.98;
    const next = document.createElement('canvas');
    next.width = Math.max(1, Math.floor(renderSource.width * factor));
    next.height = Math.max(1, Math.floor(renderSource.height * factor));
    const nextCtx = next.getContext('2d');
    if (!nextCtx) {
      next.width = 0;
      next.height = 0;
      throw new Error('Failed to get downscale context');
    }
    nextCtx.drawImage(renderSource, 0, 0, next.width, next.height);
    if (scaledSource) {
      scaledSource.width = 0;
      scaledSource.height = 0;
    }
    scaledSource = next;
    renderSource = next;
    layout = computeFrameRenderLayout(
      next.width,
      next.height,
      frameSettings,
      sizingFor(next.width)
    );
  }
  if (scaledSource) onDownscale?.();

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    if (scaledSource) {
      scaledSource.width = 0;
      scaledSource.height = 0;
    }
    throw new Error('Failed to get export context');
  }

  renderFrame({
    ctx,
    source: renderSource,
    sourceWidth: renderSource.width,
    sourceHeight: renderSource.height,
    frameSettings,
    sizingContext: sizingFor(renderSource.width),
    metadata: {
      pageTitle: payload?.pageTitle,
      domain: payload?.domain,
      url: payload?.url,
    },
    layout,
  });

  try {
    const blob = await canvasToBlob(canvas, output.mime, output.quality);
    return { blob, width: canvas.width, height: canvas.height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (scaledSource) {
      scaledSource.width = 0;
      scaledSource.height = 0;
    }
  }
};
