// Single source of truth for capture quality: the preset table and scale resolution.
//
// Every preset lists the scale each capture mode uses, so no later step has to
// re-multiply a scale. Senders put the preset name in `options.qualityPreset`; the
// background looks the name up here to read the multiplier it needs.

import type { QualityPreset } from '@/types/common';
import {
  MAX_ADAPTIVE_FULL_PAGE_OUTPUT_HEIGHT,
  MAX_ADAPTIVE_FULL_PAGE_OUTPUT_WIDTH,
  MIN_ADAPTIVE_FULL_PAGE_SCALE,
  TARGET_ADAPTIVE_FULL_PAGE_PIXELS,
} from './canvasLimits';

export { MAX_CAPTURE_PAGE_HEIGHT } from './canvasLimits';

export interface ResolvedQualityPreset {
  qualityPreset: QualityPreset;
  imageQuality: number;
}

export type SupportedQualityPreset = QualityPreset | '4k';

export interface QualityPresetDefinition {
  /** Device scale for viewport, element, region and section captures. */
  viewportScale: number;
  /** Device scale for full-page captures (sequential stitching; native full page uses the page's devicePixelRatio). */
  fullPageScale: number;
  /** Device scale for responsive breakpoint captures. */
  breakpointScale: number;
  /** Encoder quality, 0-100. */
  imageQuality: number;
}

/**
 * Encoder quality (0-100) every preset uses for JPEG and WebP. PNG ignores it. Presets own
 * this value and it is never persisted in settings, so changing it here applies to everyone.
 */
export const DEFAULT_IMAGE_QUALITY = 95;

export const QUALITY_PRESET_TABLE: Readonly<Record<QualityPreset, QualityPresetDefinition>> = {
  standard: {
    viewportScale: 2.5,
    fullPageScale: 2,
    breakpointScale: 2.5,
    imageQuality: DEFAULT_IMAGE_QUALITY,
  },
  good: {
    viewportScale: 4,
    fullPageScale: 3,
    breakpointScale: 4,
    imageQuality: DEFAULT_IMAGE_QUALITY,
  },
  super: {
    viewportScale: 7,
    fullPageScale: 7,
    breakpointScale: 7,
    imageQuality: DEFAULT_IMAGE_QUALITY,
  },
};

export const DEFAULT_QUALITY_PRESET: QualityPreset = 'good';

/** Maps the legacy '4k' value (older stored settings) to 'super'. */
export const normalizeQualityPreset = (preset?: SupportedQualityPreset): QualityPreset => {
  if (preset === '4k') return 'super';
  if (preset === 'standard' || preset === 'good' || preset === 'super') return preset;
  return DEFAULT_QUALITY_PRESET;
};

export const getQualityPresetDefinition = (
  preset?: SupportedQualityPreset
): QualityPresetDefinition => QUALITY_PRESET_TABLE[normalizeQualityPreset(preset)];

export const resolveQualityPreset = (preset?: SupportedQualityPreset): ResolvedQualityPreset => {
  const qualityPreset = normalizeQualityPreset(preset);
  return { qualityPreset, imageQuality: QUALITY_PRESET_TABLE[qualityPreset].imageQuality };
};

/** Viewport/element/region/section device scale for a preset; unset or unknown is the default preset. */
export const resolveViewportScale = (preset?: SupportedQualityPreset): number =>
  getQualityPresetDefinition(preset).viewportScale;

/** Breakpoint capture device scale for a preset; unset or unknown is the default preset. */
export const resolveBreakpointScale = (preset?: SupportedQualityPreset): number =>
  getQualityPresetDefinition(preset).breakpointScale;

const formatScale = (value: number): string => `${Number(value.toFixed(2))}x`;

/** Popup label for a preset's real scales, e.g. "7x" or "4x · full page 3x". */
export const formatPresetScaleLabel = (
  definition: Pick<QualityPresetDefinition, 'viewportScale' | 'fullPageScale'>
): string =>
  definition.viewportScale === definition.fullPageScale
    ? formatScale(definition.viewportScale)
    : `${formatScale(definition.viewportScale)} · full page ${formatScale(definition.fullPageScale)}`;

// ---- Full-page scale ----

export const STANDARD_FULL_PAGE_SCALE = QUALITY_PRESET_TABLE.standard.fullPageScale;
export const HIGH_QUALITY_FULL_PAGE_SCALE = QUALITY_PRESET_TABLE.good.fullPageScale;
export const SUPER_QUALITY_FULL_PAGE_SCALE = QUALITY_PRESET_TABLE.super.fullPageScale;

export const resolveStandardFullPageScale = (): number => STANDARD_FULL_PAGE_SCALE;

/**
 * Preferred full-page scale: an explicit `fullPageScale` wins, otherwise the preset's
 * full-page scale (unset or unknown preset is the default preset).
 */
export const resolveActualFullPageScale = (
  options: { fullPageScale?: number; qualityPreset?: SupportedQualityPreset } = {}
): number => {
  if (typeof options.fullPageScale === 'number' && Number.isFinite(options.fullPageScale)) {
    return Math.max(1, options.fullPageScale);
  }

  return getQualityPresetDefinition(options.qualityPreset).fullPageScale;
};

export interface AdaptiveFullPageScaleInput {
  viewportWidth: number;
  totalHeight: number;
  preferredScale?: number;
}

export interface AdaptiveFullPageScaleResult {
  scale: number;
  preferredScale: number;
  outputWidth: number;
  outputHeight: number;
  wasAdjusted: boolean;
}

const clampScale = (value: number, preferredScale: number): number => {
  if (!Number.isFinite(value) || value <= 0) {
    return STANDARD_FULL_PAGE_SCALE;
  }

  return Math.min(preferredScale, Math.max(MIN_ADAPTIVE_FULL_PAGE_SCALE, value));
};

export const resolveAdaptiveFullPageScale = ({
  viewportWidth,
  totalHeight,
  preferredScale,
}: AdaptiveFullPageScaleInput): AdaptiveFullPageScaleResult => {
  const safeViewportWidth = Math.max(1, Math.floor(viewportWidth));
  const safeTotalHeight = Math.max(1, Math.floor(totalHeight));
  const safePreferredScale = Math.max(1, preferredScale || STANDARD_FULL_PAGE_SCALE);

  const widthBoundScale = MAX_ADAPTIVE_FULL_PAGE_OUTPUT_WIDTH / safeViewportWidth;
  const heightBoundScale = MAX_ADAPTIVE_FULL_PAGE_OUTPUT_HEIGHT / safeTotalHeight;
  const pixelBoundScale = Math.sqrt(
    TARGET_ADAPTIVE_FULL_PAGE_PIXELS / (safeViewportWidth * safeTotalHeight)
  );

  const scale = clampScale(
    Math.min(safePreferredScale, widthBoundScale, heightBoundScale, pixelBoundScale),
    safePreferredScale
  );

  return {
    scale,
    preferredScale: safePreferredScale,
    outputWidth: Math.max(1, Math.round(safeViewportWidth * scale)),
    outputHeight: Math.max(1, Math.round(safeTotalHeight * scale)),
    wasAdjusted: scale < safePreferredScale,
  };
};
