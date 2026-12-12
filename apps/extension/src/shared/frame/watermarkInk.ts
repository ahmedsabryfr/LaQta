// Watermark colour choice: picks legible ink for the backdrop under the footer text.

import { parseHexColor } from './gradient';
import { evaluateMeshColor } from './mesh';
import type { FrameBackgroundPresetTokens } from '../frameTokens';

export type Rgb = readonly [number, number, number];

/** WCAG AA for normal text. */
export const WATERMARK_MIN_CONTRAST = 4.5;
const WATERMARK_ALPHA_MIN = 0.72;
const WATERMARK_ALPHA_STEP = 0.02;
const INK_LIGHT: Rgb = [255, 255, 255];
const INK_DARK: Rgb = [15, 23, 42];

const channelToLinear = (value: number): number => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const relativeLuminance = ([r, g, b]: Rgb): number =>
  0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);

export const contrastRatio = (a: Rgb, b: Rgb): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/** Composites `ink` at `alpha` over an opaque backdrop. */
export const blendOver = (ink: Rgb, alpha: number, backdrop: Rgb): Rgb => [
  ink[0] * alpha + backdrop[0] * (1 - alpha),
  ink[1] * alpha + backdrop[1] * (1 - alpha),
  ink[2] * alpha + backdrop[2] * (1 - alpha),
];

const worstContrast = (ink: Rgb, alpha: number, backdrops: readonly Rgb[]): number =>
  Math.min(...backdrops.map((bg) => contrastRatio(blendOver(ink, alpha, bg), bg)));

export interface WatermarkInk {
  /** Ink as an rgb() string. */
  color: string;
  alpha: number;
  /** Worst contrast over the sampled backdrop points, at the chosen alpha. */
  contrast: number;
  /** True when neither ink reaches the minimum on this backdrop; draw a backing pill instead. */
  needsBacking: boolean;
}

const toCss = ([r, g, b]: Rgb): string => `rgb(${r}, ${g}, ${b})`;

/**
 * Chooses white or near-black ink for text drawn over the given backdrop samples. Alpha is the
 * lowest value (subtle) that still reaches the minimum contrast at every sample.
 */
export const pickWatermarkInk = (
  backdrops: readonly Rgb[],
  minContrast = WATERMARK_MIN_CONTRAST
): WatermarkInk => {
  const light = worstContrast(INK_LIGHT, 1, backdrops);
  const dark = worstContrast(INK_DARK, 1, backdrops);
  const ink = dark > light ? INK_DARK : INK_LIGHT;
  const best = Math.max(light, dark);
  if (best < minContrast) {
    return { color: toCss(ink), alpha: 1, contrast: best, needsBacking: true };
  }
  for (let alpha = WATERMARK_ALPHA_MIN; alpha < 1; alpha += WATERMARK_ALPHA_STEP) {
    const rounded = Math.round(alpha * 100) / 100;
    const contrast = worstContrast(ink, rounded, backdrops);
    if (contrast >= minContrast)
      return { color: toCss(ink), alpha: rounded, contrast, needsBacking: false };
  }
  return { color: toCss(ink), alpha: 1, contrast: best, needsBacking: false };
};

/**
 * Backdrop colour at canvas point (x, y), evaluated from the preset the frame paints: the mesh,
 * the diagonal two-stop gradient or the solid fill. Ignores the card shadow; the renderer reads
 * real pixels when it can and uses this only as a fallback.
 */
export const sampleBackdropColor = (
  background: FrameBackgroundPresetTokens,
  canvasWidth: number,
  canvasHeight: number,
  x: number,
  y: number
): Rgb => {
  const a = parseHexColor(background.backgroundColorA) ?? INK_DARK;
  if (background.backgroundMode === 'mesh' && background.mesh) {
    const mesh = evaluateMeshColor(
      background.mesh,
      background.meshSpread,
      canvasWidth,
      canvasHeight,
      x,
      y
    );
    if (mesh) return [Math.round(mesh[0]), Math.round(mesh[1]), Math.round(mesh[2])];
  }
  if (background.backgroundMode === 'solid' || !background.backgroundColorB) return a;
  const b = parseHexColor(background.backgroundColorB) ?? a;
  const lenSq = canvasWidth * canvasWidth + canvasHeight * canvasHeight;
  const t =
    lenSq === 0 ? 1 : Math.min(1, Math.max(0, (x * canvasWidth + y * canvasHeight) / lenSq));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};

/** Backing pill used when no ink is legible on its own, and by the raw watermark badge. */
export const WATERMARK_PILL_FILL: Rgb = [15, 23, 42];
export const WATERMARK_PILL_ALPHA = 0.68;
export const WATERMARK_PILL_TEXT_ALPHA = 0.96;
