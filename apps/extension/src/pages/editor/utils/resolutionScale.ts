// Annotation sizing scale: how many image pixels one "1x" unit of stroke, font or radius covers.
import type { ImagePayload } from '@/types/annotation';
import { RESOLUTION_BASELINE_WIDTH } from '../constants';

export const RESOLUTION_SCALE_MIN = 1;
export const RESOLUTION_SCALE_MAX = 8;

const clampScale = (value: number) =>
  Math.min(RESOLUTION_SCALE_MAX, Math.max(RESOLUTION_SCALE_MIN, value));

interface ResolutionScaleInput {
  /** Image pixels per CSS pixel of a capture, when the capture recorded it. */
  pixelDensity?: number;
  /** Width of the image as loaded, before any crop. */
  imageWidth: number;
}

/**
 * A capture knows its density, so a 2x capture uses 2 whatever its height. Images without
 * capture metadata (pasted, opened, arranged) fall back to their width over the 1440 px
 * baseline. Height never counts: a tall full-page capture is not a denser one.
 */
export const deriveResolutionScale = ({ pixelDensity, imageWidth }: ResolutionScaleInput) => {
  if (typeof pixelDensity === 'number' && Number.isFinite(pixelDensity) && pixelDensity > 0) {
    return clampScale(pixelDensity);
  }
  if (!(imageWidth > 0) || !Number.isFinite(imageWidth)) return RESOLUTION_SCALE_MIN;
  return clampScale(imageWidth / RESOLUTION_BASELINE_WIDTH);
};

/**
 * The capture density carried by a payload. Arranged multi-image compositions also record a
 * density, but it describes the composed canvas (always 1), not the screenshots inside it.
 */
export const getCaptureDensity = (payload: ImagePayload | null | undefined) =>
  payload && !payload.composition ? payload.pixelDensity : undefined;

/**
 * Size controls (stroke width, font size, blur strength, highlighter height) show 1x units;
 * shapes store image pixels. These convert between the two so a control always reads the
 * same number for the same visual size, whatever the image density.
 */
export const toStoredSize = (controlValue: number, resolutionScale: number) =>
  controlValue * (resolutionScale > 0 ? resolutionScale : 1);

export const toControlSize = (storedValue: number, resolutionScale: number) =>
  Math.max(1, Math.round(storedValue / (resolutionScale > 0 ? resolutionScale : 1)));
