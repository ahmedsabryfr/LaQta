// Watermark drawing: the raw-capture badge and the framed-export footer text.

import { clamp, drawRoundedRectPath } from './primitives';
import type { Frame2DContext, FrameLayout } from './types';
import {
  type Rgb,
  WATERMARK_PILL_ALPHA,
  WATERMARK_PILL_FILL,
  WATERMARK_PILL_TEXT_ALPHA,
  pickWatermarkInk,
  sampleBackdropColor,
} from './watermarkInk';

const RAW_WATERMARK_TEXT = 'Captured with LaQta';
const RAW_WATERMARK_FONT_BASE_SIZE = 14;
const RAW_WATERMARK_FONT_MIN = 11;
const RAW_WATERMARK_FONT_MAX = 28;
const RAW_WATERMARK_PADDING_X_BASE = 14;
const RAW_WATERMARK_PADDING_Y_BASE = 8;
const RAW_WATERMARK_RADIUS_BASE = 999;
const RAW_WATERMARK_MARGIN_X_BASE = 14;
const RAW_WATERMARK_MARGIN_Y_BASE = 14;
const WATERMARK_SCALE_REFERENCE_PIXELS = 1600 * 900;
const RAW_WATERMARK_SCALE_MIN = 0.85;
const RAW_WATERMARK_SCALE_MAX = 3.6;

const getWatermarkResolutionScale = (
  canvasWidth: number,
  canvasHeight: number,
  minScale: number,
  maxScale: number
): number => {
  const pixelArea = Math.max(1, canvasWidth * canvasHeight);
  return clamp(Math.sqrt(pixelArea / WATERMARK_SCALE_REFERENCE_PIXELS), minScale, maxScale);
};

interface RenderRawWatermarkArgs {
  ctx: Frame2DContext;
  canvasWidth: number;
  canvasHeight: number;
}

export const renderRawWatermark = ({
  ctx,
  canvasWidth,
  canvasHeight,
}: RenderRawWatermarkArgs): void => {
  const scale = getWatermarkResolutionScale(
    canvasWidth,
    canvasHeight,
    RAW_WATERMARK_SCALE_MIN,
    RAW_WATERMARK_SCALE_MAX
  );
  const fontSize = clamp(
    Math.round(RAW_WATERMARK_FONT_BASE_SIZE * scale),
    RAW_WATERMARK_FONT_MIN,
    RAW_WATERMARK_FONT_MAX
  );
  const paddingX = Math.round(RAW_WATERMARK_PADDING_X_BASE * scale);
  const paddingY = Math.round(RAW_WATERMARK_PADDING_Y_BASE * scale);
  const marginX = Math.round(RAW_WATERMARK_MARGIN_X_BASE * scale);
  const marginY = Math.round(RAW_WATERMARK_MARGIN_Y_BASE * scale);

  ctx.save();
  ctx.font = `600 ${fontSize}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
  const textWidth = ctx.measureText(RAW_WATERMARK_TEXT).width;
  const badgeHeight = fontSize + paddingY * 2;
  const badgeWidth = textWidth + paddingX * 2;
  const badgeX = Math.max(0, canvasWidth - badgeWidth - marginX);
  const badgeY = Math.max(0, canvasHeight - badgeHeight - marginY);
  const badgeRadius = Math.min(
    Math.round(RAW_WATERMARK_RADIUS_BASE * scale),
    badgeHeight / 2,
    badgeWidth / 2
  );

  drawRoundedRectPath(ctx, badgeX, badgeY, badgeWidth, badgeHeight, badgeRadius);
  ctx.fillStyle = `rgba(${WATERMARK_PILL_FILL.join(', ')}, ${WATERMARK_PILL_ALPHA})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = Math.max(1, Math.round(scale));
  ctx.stroke();

  ctx.fillStyle = `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(RAW_WATERMARK_TEXT, badgeX + paddingX, badgeY + badgeHeight / 2);
  ctx.restore();
};

const FRAME_WATERMARK_FONT_FAMILY =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
/** Cap height and descender share of the font size, for placing and sampling the text box. */
const CAP_SHARE = 0.72;
const DESCENDER_SHARE = 0.24;

/**
 * Darkest and lightest pixels the canvas actually holds in a box, so the ink is checked against
 * the real backdrop, shadow included. Returns null when the context cannot read pixels (tests,
 * tainted or lost canvases); the caller then falls back to evaluating the background.
 */
const readBackdropExtremes = (
  ctx: Frame2DContext,
  canvasWidth: number,
  canvasHeight: number,
  left: number,
  top: number,
  right: number,
  bottom: number
): Rgb[] | null => {
  const x0 = Math.max(0, Math.floor(left));
  const y0 = Math.max(0, Math.floor(top));
  const x1 = Math.min(canvasWidth, Math.ceil(right));
  const y1 = Math.min(canvasHeight, Math.ceil(bottom));
  if (x1 <= x0 || y1 <= y0 || typeof ctx.getImageData !== 'function') return null;
  let data: Uint8ClampedArray | undefined;
  try {
    data = (ctx.getImageData(x0, y0, x1 - x0, y1 - y0) as ImageData | undefined)?.data;
  } catch {
    return null;
  }
  if (!data || data.length < 4) return null;
  let darkest = 0;
  let lightest = 0;
  let minLuma = Infinity;
  let maxLuma = -Infinity;
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (luma < minLuma) {
      minLuma = luma;
      darkest = i;
    }
    if (luma > maxLuma) {
      maxLuma = luma;
      lightest = i;
    }
  }
  return [darkest, lightest].map((i): Rgb => [data![i], data![i + 1], data![i + 2]]);
};

/**
 * True when the padding below the window is too thin for the footer text, so the watermark goes
 * on a badge inside the page's bottom-right corner instead.
 */
export const isFrameWatermarkOnCard = (layout: FrameLayout): boolean => {
  const {
    canvasHeight,
    cardY,
    cardHeight,
    scaledWatermarkFontSize: fontSize,
    scaledWatermarkMargin: margin,
    scaledWatermarkCardGap,
  } = layout;
  const cardBottom = cardY + cardHeight;
  const bottomSpace = canvasHeight - cardBottom;
  const capHeight = fontSize * CAP_SHARE;
  const baseline = Math.min(canvasHeight - margin, canvasHeight - bottomSpace / 2 + capHeight / 2);
  return baseline - capHeight < cardBottom + scaledWatermarkCardGap;
};

/**
 * Draws the footer watermark on a framed export (step 10 of the frame render). Size, letter
 * spacing and margins come from the layout, so they follow the image's pixel density.
 *
 * The text sits centred under the window, its caps centred in the bottom padding. Centred keeps
 * it clear of the window's ambient shadow, which is darkest under the middle but spreads evenly,
 * and balances the centred address pill above. Ink (white or near-black) and its alpha are chosen
 * from the pixels actually under the text box, read back with getImageData, so the 4.5:1 check
 * covers the mesh and the shadow alike; when pixels cannot be read it evaluates the background
 * preset instead. When no ink reaches 4.5:1, or the padding is too thin to keep the text off the
 * window, it sits on the dark badge the raw watermark uses (inside the page's bottom-right
 * corner when there is no room below).
 */
export const drawFrameWatermark = (ctx: Frame2DContext, layout: FrameLayout): void => {
  const {
    canvasWidth,
    canvasHeight,
    cardY,
    cardHeight,
    imageX,
    imageY,
    imageWidth,
    imageHeight,
    scaledWatermarkFontSize: fontSize,
    scaledWatermarkMargin: margin,
    scaledWatermarkLetterSpacing,
    background,
  } = layout;
  ctx.save();
  ctx.font = `500 ${fontSize}px ${FRAME_WATERMARK_FONT_FAMILY}`;
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = `${scaledWatermarkLetterSpacing}px`;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const textWidth = ctx.measureText(RAW_WATERMARK_TEXT).width;
  const cardBottom = cardY + cardHeight;
  const bottomSpace = canvasHeight - cardBottom;
  const capHeight = fontSize * CAP_SHARE;
  const descent = fontSize * DESCENDER_SHARE;
  // Caps centred in the bottom padding, never closer to the canvas edge than the margin.
  let baseline = Math.min(canvasHeight - margin, canvasHeight - bottomSpace / 2 + capHeight / 2);
  let left = canvasWidth / 2 - textWidth / 2;
  const onCard = isFrameWatermarkOnCard(layout);

  const padX = fontSize * 0.85;
  const padY = fontSize * 0.5;
  if (onCard) {
    // No room below the window: a badge inside the page's bottom-right corner.
    left = imageX + imageWidth - margin - padX - textWidth;
    baseline = imageY + imageHeight - margin - padY - descent;
  }
  const top = baseline - capHeight;
  const right = left + textWidth;

  let needsBacking = onCard;
  if (!onCard) {
    const samples =
      readBackdropExtremes(ctx, canvasWidth, canvasHeight, left, top, right, baseline + descent) ??
      [left, (left + right) / 2, right].flatMap((x) =>
        [top, baseline].map((y) => sampleBackdropColor(background, canvasWidth, canvasHeight, x, y))
      );
    const ink = pickWatermarkInk(samples);
    needsBacking = ink.needsBacking;
    if (!needsBacking) {
      ctx.fillStyle = ink.color;
      ctx.globalAlpha = ink.alpha;
    }
  }
  if (needsBacking) {
    const height = capHeight + descent + padY * 2;
    drawRoundedRectPath(ctx, left - padX, top - padY, textWidth + padX * 2, height, height / 2);
    ctx.fillStyle = `rgba(${WATERMARK_PILL_FILL.join(', ')}, ${WATERMARK_PILL_ALPHA})`;
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`;
  }
  ctx.fillText(RAW_WATERMARK_TEXT, left, baseline);
  ctx.restore();
};
