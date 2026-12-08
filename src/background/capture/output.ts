// Hard output-size limits and scale/dimension computation for captures.

import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE } from '@/shared/canvasLimits';
import { resolveBreakpointScale, resolveViewportScale } from '@/shared/quality';
import type { CaptureOptions } from '@/types/messages';

export interface OutputDims {
  outW: number;
  outH: number;
  scale: number;
}

/**
 * Lowers a capture scale so the output stays within the per-dimension and
 * total-pixel limits. May return a value below 1 for very large areas.
 */
export const clampScaleToOutputLimits = (
  widthCss: number,
  heightCss: number,
  scale: number
): number => {
  const w = Math.max(1, widthCss);
  const h = Math.max(1, heightCss);
  const maxScale = Math.min(MAX_CANVAS_SIDE / Math.max(w, h), Math.sqrt(MAX_CANVAS_AREA / (w * h)));
  return Math.min(scale, maxScale);
};

export type OutputScaleKind = 'viewport' | 'breakpoint';

// Compute desired output dimensions and scale. `options.qualityPreset` is the preset sent by
// the UI; the device scale for the capture kind comes from the quality table.
export const computeOutputDimsAndScale = (
  widthCss: number,
  heightCss: number,
  options: CaptureOptions = {},
  kind: OutputScaleKind = 'viewport'
): OutputDims => {
  const w = Math.max(1, Math.floor(widthCss));
  const h = Math.max(1, Math.floor(heightCss));
  return {
    outW: w,
    outH: h,
    scale: clampScaleToOutputLimits(
      w,
      h,
      Math.max(
        1,
        kind === 'breakpoint'
          ? resolveBreakpointScale(options.qualityPreset)
          : resolveViewportScale(options.qualityPreset)
      )
    ),
  };
};
