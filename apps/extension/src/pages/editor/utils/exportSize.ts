// Export size: what Original, 1× and Custom resolve to, and how a downscale is resampled.
// Pure, so the numbers the Export panel shows are the numbers the export writes.

export type ExportSizeMode = 'original' | '1x' | 'custom';

export interface ExportSizeChoice {
  mode: ExportSizeMode;
  /** Output width for `custom`, in pixels. The height follows the image's aspect ratio. */
  customWidth?: number;
}

export const ORIGINAL_SIZE: ExportSizeChoice = { mode: 'original' };

export interface ExportDimensions {
  width: number;
  height: number;
  /** True when the output is the image's own size: copied 1:1, never resampled. */
  isOriginal: boolean;
}

const isUsableDensity = (density: number | undefined): density is number =>
  typeof density === 'number' && Number.isFinite(density) && density > 1;

/**
 * Whether 1× is a real choice: only a capture denser than one image pixel per CSS pixel has a
 * smaller 1× size. Imports, boards and 1× captures have nothing to shrink to.
 */
export const canExportAtOneX = (density: number | undefined): boolean => isUsableDensity(density);

/** Height that keeps the image's aspect ratio at `width`, at least 1 px. */
export const heightForWidth = (width: number, imageWidth: number, imageHeight: number) =>
  Math.max(1, Math.round((width * imageHeight) / Math.max(1, imageWidth)));

/** Width that keeps the image's aspect ratio at `height`, at least 1 px. */
export const widthForHeight = (height: number, imageWidth: number, imageHeight: number) =>
  Math.max(1, Math.round((height * imageWidth) / Math.max(1, imageHeight)));

/** A custom width as a whole number from 1 to the image width (exports never upscale). */
export const clampCustomWidth = (width: number, imageWidth: number): number => {
  const max = Math.max(1, Math.round(imageWidth));
  if (!Number.isFinite(width)) return max;
  return Math.min(max, Math.max(1, Math.round(width)));
};

/**
 * The output size for a choice. Original is the image size. 1× divides by the capture density
 * (and is the original when there is no density to divide by). Custom keeps the aspect ratio and
 * never goes above the original; a custom width equal to the image width is the original.
 */
export const resolveExportDimensions = (
  imageWidth: number,
  imageHeight: number,
  choice: ExportSizeChoice,
  density?: number
): ExportDimensions => {
  const width = Math.max(1, Math.round(imageWidth));
  const height = Math.max(1, Math.round(imageHeight));
  const original = { width, height, isOriginal: true };

  if (choice.mode === '1x') {
    if (!isUsableDensity(density)) return original;
    const outWidth = Math.max(1, Math.round(width / density));
    if (outWidth >= width) return original;
    return { width: outWidth, height: heightForWidth(outWidth, width, height), isOriginal: false };
  }

  if (choice.mode === 'custom') {
    const outWidth = clampCustomWidth(choice.customWidth ?? width, width);
    if (outWidth >= width) return original;
    return { width: outWidth, height: heightForWidth(outWidth, width, height), isOriginal: false };
  }

  return original;
};

/**
 * Intermediate sizes for a high-quality downscale. Each step at most halves the size, so the
 * browser's smoothing filter never skips source pixels (one big jump aliases fine detail such
 * as text). The last entry is the target. Empty when nothing shrinks.
 */
export const planResampleSteps = (
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number
): Array<{ width: number; height: number }> => {
  const tw = Math.max(1, Math.round(targetWidth));
  const th = Math.max(1, Math.round(targetHeight));
  if (tw >= sourceWidth && th >= sourceHeight) return [];
  const steps: Array<{ width: number; height: number }> = [];
  let w = sourceWidth;
  let h = sourceHeight;
  while (w > tw * 2 || h > th * 2) {
    w = Math.max(tw, Math.ceil(w / 2));
    h = Math.max(th, Math.ceil(h / 2));
    steps.push({ width: w, height: h });
  }
  steps.push({ width: tw, height: th });
  return steps;
};

/** "2880 × 1800 px". */
export const formatDimensions = ({ width, height }: { width: number; height: number }) =>
  `${Math.round(width)} × ${Math.round(height)} px`;
