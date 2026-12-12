// Frame sizing math: computes card, chrome and canvas dimensions for a framed export.

import { MAX_FRAME_CANVAS_PIXELS } from '../canvasLimits';
import { normalizeFrameExportSettings, type FrameExportSettings } from '../../types/settings';
import { PRESET_TOKENS } from '../frameTokens';
import { resolveFrameBackgroundTokens } from './customBackground';
import { backgroundTint, deriveWindowPalette } from './color';
import { clamp } from './primitives';
import type { FrameLayout, FrameSizingContext } from './types';

// Every decoration size below is defined in CSS pixels at density 1 and multiplied by the
// image's pixel density (image px per CSS px), so a frame looks the same on a 1x and a 2x
// capture, just sharper. The user-set padding is CSS px too and scales the same way.
// The minimums only protect tiny captures; they scale with density as well.
const FRAME_DENSITY_MIN = 0.25;
const FRAME_DENSITY_MAX = 12;
const FRAME_PADDING_MIN = 16;
/** Toolbar height. */
const FRAME_TOP_BAR_BASE_HEIGHT = 42;
const FRAME_TOP_BAR_MIN = 32;
/** Inset window: window material left, right and below the page. */
const FRAME_INSET_GUTTER_BASE = 7;
const FRAME_RADIUS_MIN = 10;
const FRAME_INNER_RADIUS_MIN = 4;
const FRAME_SHADOW_BLUR_MIN = 12;
const FRAME_SHADOW_OFFSET_Y_MIN = 4;
export const FRAME_STROKE_WIDTH_MIN = 1;
const FRAME_STROKE_WIDTH_BASE = 1;
export const FRAME_WATERMARK_FONT_BASE_SIZE = 12;
/** Least distance from the canvas bottom to the watermark baseline. */
export const FRAME_WATERMARK_MARGIN_BASE = 14;
const FRAME_WATERMARK_LETTER_SPACING_BASE = 0.4;
/** Least gap between the window's bottom edge and the top of the watermark text. */
const FRAME_WATERMARK_CARD_GAP_BASE = 6;

/**
 * Factor in (0, 1] that shrinks a natural canvas so it fits both a pixel budget and an
 * optional per-side limit. Returns 1 when it already fits.
 */
export const computeFrameDownScale = (
  naturalWidth: number,
  naturalHeight: number,
  maxPixels: number,
  maxSide = Number.POSITIVE_INFINITY
): number => {
  const width = Math.max(1, naturalWidth);
  const height = Math.max(1, naturalHeight);
  const pixels = width * height;
  return Math.min(
    1,
    pixels > maxPixels ? Math.sqrt(maxPixels / pixels) : 1,
    maxSide / width,
    maxSide / height
  );
};

/**
 * Image pixels per CSS pixel for a frame, the single scale every decoration follows.
 * Sources, in priority order:
 * 1. `pixelDensity`, when the caller knows it (editor exports of a captured image).
 * 2. The bitmap size over its CSS size (`sourceCssWidth`/`sourceCssHeight`), exact for
 *    every background capture because the density already folds in DPR, quality and any
 *    adaptive downscale.
 * 3. `captureScale`, the capture's known scale.
 * 4. 1, for images with no capture metadata (pasted or opened files).
 */
export const resolveFrameDensity = (
  sourceWidth: number,
  sourceHeight: number,
  sizingContext?: FrameSizingContext
): number => {
  const explicit = sizingContext?.pixelDensity;
  if (explicit && Number.isFinite(explicit) && explicit > 0) {
    return clamp(explicit, FRAME_DENSITY_MIN, FRAME_DENSITY_MAX);
  }
  const cssWidth = Math.round(sizingContext?.sourceCssWidth || 0);
  const cssHeight = Math.round(sizingContext?.sourceCssHeight || 0);
  if (cssWidth > 0 || cssHeight > 0) {
    const ratio = Math.max(
      cssWidth > 0 ? sourceWidth / cssWidth : 0,
      cssHeight > 0 ? sourceHeight / cssHeight : 0
    );
    if (Number.isFinite(ratio) && ratio > 0) {
      return clamp(ratio, FRAME_DENSITY_MIN, FRAME_DENSITY_MAX);
    }
  }
  const captureScale = sizingContext?.captureScale;
  if (captureScale && Number.isFinite(captureScale) && captureScale > 0) {
    return clamp(captureScale, 1, FRAME_DENSITY_MAX);
  }
  return 1;
};

export const computeFrameRenderLayout = (
  sourceWidth: number,
  sourceHeight: number,
  frameSettings: FrameExportSettings,
  sizingContext?: FrameSizingContext,
  maxPixels = MAX_FRAME_CANVAS_PIXELS,
  maxSide = Number.POSITIVE_INFINITY
): FrameLayout => {
  const normalizedSettings = normalizeFrameExportSettings(frameSettings);
  const preset = PRESET_TOKENS[normalizedSettings.preset] || PRESET_TOKENS.social;
  const themeName = normalizedSettings.theme === 'dark' ? 'dark' : 'light';
  const background = resolveFrameBackgroundTokens(
    normalizedSettings.backgroundPreset,
    normalizedSettings.customBackground
  );
  const windowStyle = normalizedSettings.windowStyle === 'flat' ? 'flat' : 'inset';
  const frameScale = resolveFrameDensity(sourceWidth, sourceHeight, sizingContext);
  const effectivePadding =
    !normalizedSettings.paddingEnabled || normalizedSettings.padding <= 0
      ? 0
      : Math.round(
          Math.max(normalizedSettings.padding * frameScale, FRAME_PADDING_MIN * frameScale)
        );
  const topBarHeight = Math.max(
    Math.round(FRAME_TOP_BAR_BASE_HEIGHT * frameScale),
    Math.round(FRAME_TOP_BAR_MIN * frameScale)
  );
  // Whole image pixels, so the page lands on integer positions and is copied 1:1.
  const gutter = windowStyle === 'inset' ? Math.round(FRAME_INSET_GUTTER_BASE * frameScale) : 0;
  const radius = Math.max(
    Math.round(preset.cardRadius * frameScale),
    Math.round(FRAME_RADIUS_MIN * frameScale)
  );
  const innerRadius = Math.max(
    Math.round(preset.innerRadius * frameScale),
    Math.round(FRAME_INNER_RADIUS_MIN * frameScale)
  );
  const shadowBlur = Math.max(preset.shadowBlur, FRAME_SHADOW_BLUR_MIN) * frameScale;
  const shadowOffsetY = Math.max(preset.shadowY, FRAME_SHADOW_OFFSET_Y_MIN) * frameScale;
  const strokeWidth = Math.max(FRAME_STROKE_WIDTH_MIN, frameScale * FRAME_STROKE_WIDTH_BASE);

  const windowWidth = sourceWidth + gutter * 2;
  const windowHeight = sourceHeight + topBarHeight + gutter;
  const naturalCanvasWidth = windowWidth + effectivePadding * 2;
  const naturalCanvasHeight = windowHeight + effectivePadding * 2;
  const downScale = computeFrameDownScale(
    naturalCanvasWidth,
    naturalCanvasHeight,
    maxPixels,
    maxSide
  );
  const unit = frameScale * downScale;

  const canvasWidth = Math.max(FRAME_STROKE_WIDTH_MIN, Math.round(naturalCanvasWidth * downScale));
  const canvasHeight = Math.max(
    FRAME_STROKE_WIDTH_MIN,
    Math.round(naturalCanvasHeight * downScale)
  );
  const scaledPadding = effectivePadding * downScale;
  const scaledGutter = gutter * downScale;
  const scaledTopBarHeight = topBarHeight * downScale;
  const cardX = scaledPadding;
  const cardY = scaledPadding;

  return {
    frameScale,
    downScale,
    scaledUnit: unit,
    windowStyle,
    canvasWidth,
    canvasHeight,
    cardX,
    cardY,
    cardWidth: windowWidth * downScale,
    cardHeight: windowHeight * downScale,
    imageX: cardX + scaledGutter,
    imageY: cardY + scaledTopBarHeight,
    imageWidth: sourceWidth * downScale,
    imageHeight: sourceHeight * downScale,
    scaledPadding,
    scaledGutter,
    scaledRadius: radius * downScale,
    scaledInnerRadius: innerRadius * downScale,
    scaledShadowBlur: shadowBlur * downScale,
    scaledShadowOffsetY: shadowOffsetY * downScale,
    scaledContactBlur: preset.contactBlur * unit,
    scaledContactOffsetY: preset.contactY * unit,
    scaledStrokeWidth: strokeWidth * downScale,
    scaledTopBarHeight,
    scaledWatermarkFontSize: FRAME_WATERMARK_FONT_BASE_SIZE * unit,
    scaledWatermarkMargin: FRAME_WATERMARK_MARGIN_BASE * unit,
    scaledWatermarkLetterSpacing: FRAME_WATERMARK_LETTER_SPACING_BASE * unit,
    scaledWatermarkCardGap: FRAME_WATERMARK_CARD_GAP_BASE * unit,
    background,
    preset,
    themeName,
    palette: deriveWindowPalette(backgroundTint(background), themeName),
  };
};
