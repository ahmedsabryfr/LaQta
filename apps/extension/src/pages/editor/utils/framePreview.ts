// The Export panel's canvas preview: the frame drawn by the export's own renderer, with a hole
// where the page goes, so the live Konva stage shows through. It is a plain canvas outside Konva,
// so it can never reach an export and redrawing annotations never touches it.
import { computeFrameRenderLayout, renderFrame } from '@/shared/frameRenderer';
import type { FrameLayout, FrameMetadata } from '@/shared/frame/types';
import { drawRoundedRectPath } from '@/shared/frame/primitives';
import { FRAME_STROKE_WIDTH_MIN } from '@/shared/frame/layout';
import {
  drawFrameWatermark,
  isFrameWatermarkOnCard,
  renderRawWatermark,
} from '@/shared/frame/watermark';
import type { FrameExportSettings } from '@/types/settings';

/** Space the frame adds around the image, in image pixels. */
export interface FrameInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const NO_FRAME_INSETS: FrameInsets = { left: 0, top: 0, right: 0, bottom: 0 };

/** The frame's margins around an image, as the export lays them out. */
export const getFrameInsets = (
  imageWidth: number,
  imageHeight: number,
  frameSettings: FrameExportSettings,
  density: number
): FrameInsets => {
  if (!frameSettings.frameEnabled || imageWidth <= 0 || imageHeight <= 0) return NO_FRAME_INSETS;
  const layout = computeFrameRenderLayout(imageWidth, imageHeight, frameSettings, {
    pixelDensity: density,
  });
  // A layout shrunk to the frame's pixel budget is still the same shape; undo the shrink.
  const toImage = imageWidth / Math.max(1e-9, layout.imageWidth);
  return {
    left: layout.imageX * toImage,
    top: layout.imageY * toImage,
    right: (layout.canvasWidth - layout.imageX - layout.imageWidth) * toImage,
    bottom: (layout.canvasHeight - layout.imageY - layout.imageHeight) * toImage,
  };
};

/** Largest preview canvas, in pixels; past this the preview is drawn softer, never bigger. */
export const MAX_PREVIEW_PIXELS = 12_000_000;

/**
 * Preview pixels per image pixel: one per device pixel at the current zoom, capped so the framed
 * canvas stays within MAX_PREVIEW_PIXELS and never above 2.
 */
export const getPreviewScale = (
  framedWidth: number,
  framedHeight: number,
  displayScale: number,
  devicePixelRatio: number
): number => {
  const wanted = Math.max(0.01, displayScale * (devicePixelRatio > 0 ? devicePixelRatio : 1));
  const budget = Math.sqrt(MAX_PREVIEW_PIXELS / Math.max(1, framedWidth * framedHeight));
  return Math.min(wanted, budget, 2);
};

let emptySource: HTMLCanvasElement | null = null;
const getEmptySource = () => {
  if (!emptySource) {
    emptySource = document.createElement('canvas');
    emptySource.width = 1;
    emptySource.height = 1;
  }
  return emptySource;
};

interface RenderFramePreviewArgs {
  canvas: HTMLCanvasElement;
  imageWidth: number;
  imageHeight: number;
  /** Preview pixels per image pixel. */
  scale: number;
  frameSettings: FrameExportSettings;
  density: number;
  metadata?: FrameMetadata;
}

/**
 * Draws the frame at `scale` with the page area cut out. Everything the export draws over the
 * page (the inset hairline, a watermark badge when there is no room below) is put back on top.
 */
export const renderFramePreview = ({
  canvas,
  imageWidth,
  imageHeight,
  scale,
  frameSettings,
  density,
  metadata,
}: RenderFramePreviewArgs): FrameLayout | null => {
  const sourceWidth = Math.max(1, Math.round(imageWidth * scale));
  const sourceHeight = Math.max(1, Math.round(imageHeight * scale));
  // The same rule the export uses when it frames a smaller canvas: density follows the size.
  const sizingContext = { pixelDensity: density * (sourceWidth / Math.max(1, imageWidth)) };
  const layout = computeFrameRenderLayout(sourceWidth, sourceHeight, frameSettings, sizingContext);
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  renderFrame({
    ctx,
    source: getEmptySource(),
    sourceWidth,
    sourceHeight,
    frameSettings,
    sizingContext,
    metadata,
    layout,
  });

  const {
    cardX,
    cardY,
    cardWidth,
    cardHeight,
    imageX,
    imageY,
    imageWidth: pageWidth,
    imageHeight: pageHeight,
    scaledRadius,
    scaledInnerRadius,
    scaledStrokeWidth,
    windowStyle,
    palette,
  } = layout;

  // Cut the page out, clipped like the export clips the screenshot.
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
  ctx.clip();
  if (windowStyle === 'inset') {
    drawRoundedRectPath(ctx, imageX, imageY, pageWidth, pageHeight, scaledInnerRadius);
    ctx.clip();
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillRect(imageX, imageY, pageWidth, pageHeight);
  ctx.restore();

  if (windowStyle === 'inset') {
    const hairline = Math.max(FRAME_STROKE_WIDTH_MIN, scaledStrokeWidth);
    drawRoundedRectPath(
      ctx,
      imageX + hairline / 2,
      imageY + hairline / 2,
      pageWidth - hairline,
      pageHeight - hairline,
      Math.max(0, scaledInnerRadius - hairline / 2)
    );
    ctx.strokeStyle = palette.pageStroke;
    ctx.lineWidth = hairline;
    ctx.stroke();
  }

  if (frameSettings.watermarkEnabled && isFrameWatermarkOnCard(layout)) {
    drawFrameWatermark(ctx, layout);
  }

  return layout;
};

interface RenderWatermarkPreviewArgs {
  canvas: HTMLCanvasElement;
  /** Preview canvas size in pixels (the stage at device resolution). */
  width: number;
  height: number;
  /** The export's size, which the watermark is sized from. */
  outputWidth: number;
  outputHeight: number;
}

/** The unframed watermark badge, drawn as it will sit on an export of the given size. */
export const renderWatermarkPreview = ({
  canvas,
  width,
  height,
  outputWidth,
  outputHeight,
}: RenderWatermarkPreviewArgs) => {
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(
    canvas.width / Math.max(1, outputWidth),
    0,
    0,
    canvas.height / Math.max(1, outputHeight),
    0,
    0
  );
  renderRawWatermark({ ctx, canvasWidth: outputWidth, canvasHeight: outputHeight });
};
