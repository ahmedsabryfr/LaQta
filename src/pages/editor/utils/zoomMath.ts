// Zoom maths for the editor canvas. "Display scale" is CSS pixels per image pixel; the zoom
// percentage is relative to 1:1, where one image pixel covers one device pixel. Pure, so it can
// be tested without a browser.
import { MAX_CANVAS_SIDE, MAX_WORKING_CANVAS_PIXELS } from '@/shared/canvasLimits';

/** Fit follows the canvas size; scale is a fixed display scale. */
export type ZoomState = { mode: 'fit' } | { mode: 'scale'; scale: number };

export const ZOOM_FIT: ZoomState = { mode: 'fit' };

/** Steps for zoom in and out, as fractions of 1:1. */
export const ZOOM_LEVELS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.5, 2, 3, 4, 6, 8] as const;

/** Multiplier per wheel notch: zoom in multiplies by it, zoom out divides by it. */
export const WHEEL_ZOOM_FACTOR = 1.1;

/** Blank space, in CSS pixels, kept around the image inside the scroll area. */
export const CANVAS_PADDING = 16;

const LEVEL_TOLERANCE = 0.005;

const safeRatio = (devicePixelRatio: number) =>
  Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;

/** The display scale at which one image pixel covers one device pixel. */
export const getOneToOneScale = (devicePixelRatio: number) => 1 / safeRatio(devicePixelRatio);

/** The zoom as a percentage of 1:1, for the zoom readout. */
export const toZoomPercent = (displayScale: number, devicePixelRatio: number) =>
  Math.round(displayScale * safeRatio(devicePixelRatio) * 100);

export interface ZoomBounds {
  min: number;
  max: number;
}

/**
 * The display scales the canvas can use. The stage is one canvas per layer at the full zoomed
 * size, so the top is capped by the browser's per-side limit and the editor's canvas memory
 * budget, and by 800%. The bottom reaches 10% of 1:1 or the fit scale, whichever is smaller.
 */
export const getZoomBounds = (
  imageSize: { width: number; height: number },
  fitScale: number,
  devicePixelRatio: number
): ZoomBounds => {
  const ratio = safeRatio(devicePixelRatio);
  const width = Math.max(1, imageSize.width);
  const height = Math.max(1, imageSize.height);
  const levelMax = ZOOM_LEVELS[ZOOM_LEVELS.length - 1] / ratio;
  const sideMax = MAX_CANVAS_SIDE / (Math.max(width, height) * ratio);
  const areaMax = Math.sqrt(MAX_WORKING_CANVAS_PIXELS / (width * height)) / ratio;
  const max = Math.max(fitScale, Math.min(levelMax, sideMax, areaMax));
  const min = Math.min(fitScale, ZOOM_LEVELS[0] / ratio);
  return { min, max };
};

export const clampScale = (scale: number, bounds: ZoomBounds) =>
  Math.min(bounds.max, Math.max(bounds.min, scale));

export const resolveDisplayScale = (zoom: ZoomState, fitScale: number, bounds: ZoomBounds) =>
  zoom.mode === 'fit' ? fitScale : clampScale(zoom.scale, bounds);

/** True when 1:1 fits inside the canvas limits for this image. */
export const canShowOneToOne = (bounds: ZoomBounds, devicePixelRatio: number) =>
  getOneToOneScale(devicePixelRatio) <= bounds.max + 1e-9;

/** The next zoom level up or down from the current scale, kept inside the bounds. */
export const stepZoomScale = (
  current: number,
  direction: 1 | -1,
  devicePixelRatio: number,
  bounds: ZoomBounds
): number => {
  const ratio = safeRatio(devicePixelRatio);
  const level = current * ratio;
  const next =
    direction > 0
      ? ZOOM_LEVELS.find((candidate) => candidate > level * (1 + LEVEL_TOLERANCE))
      : [...ZOOM_LEVELS].reverse().find((candidate) => candidate < level * (1 - LEVEL_TOLERANCE));
  const target = next === undefined ? (direction > 0 ? bounds.max : bounds.min) : next / ratio;
  return clampScale(target, bounds);
};

/** The scale after one wheel notch; `deltaY` below zero zooms in. */
export const wheelZoomScale = (current: number, deltaY: number, bounds: ZoomBounds) =>
  clampScale(deltaY < 0 ? current * WHEEL_ZOOM_FACTOR : current / WHEEL_ZOOM_FACTOR, bounds);

/**
 * Space kept around the stage on each side, in whole CSS pixels: the Export panel's frame preview
 * draws there. Zero when nothing surrounds the stage.
 */
export interface StageInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const NO_STAGE_INSETS: StageInsets = { left: 0, top: 0, right: 0, bottom: 0 };

/**
 * Where the stage sits inside the scroll area along one axis: centred on whole CSS pixels when it
 * fits (whole pixels keep 1:1 crisp), otherwise after the padding. With insets, the stage and
 * the space around it are centred together.
 */
export const getStageOffset = (
  stageSize: number,
  viewportSize: number,
  padding = CANVAS_PADDING,
  insetBefore = 0,
  insetAfter = 0
) => {
  const framedSize = stageSize + insetBefore + insetAfter;
  return (
    (framedSize + padding * 2 > viewportSize
      ? padding
      : Math.floor((viewportSize - framedSize) / 2)) + insetBefore
  );
};

/** The scroll area's content size along one axis. */
export const getContentSize = (
  stageSize: number,
  viewportSize: number,
  padding = CANVAS_PADDING,
  insetTotal = 0
) => Math.max(Math.ceil(stageSize + insetTotal) + padding * 2, viewportSize);

/** The stage's offset on both axes. */
export const getStageOffsets = (
  stageWidth: number,
  stageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  insets: StageInsets = NO_STAGE_INSETS
) => ({
  x: getStageOffset(stageWidth, viewportWidth, CANVAS_PADDING, insets.left, insets.right),
  y: getStageOffset(stageHeight, viewportHeight, CANVAS_PADDING, insets.top, insets.bottom),
});

export interface ZoomAnchor {
  /** The image point to keep still, in image pixels. */
  imageX: number;
  imageY: number;
  /** Where that point is in the visible area, in CSS pixels from its top-left corner. */
  viewX: number;
  viewY: number;
}

/** The image point under a point of the visible area, for zooming around it. */
export const getZoomAnchor = (
  view: { x: number; y: number },
  scroll: { left: number; top: number },
  offset: { x: number; y: number },
  displayScale: number
): ZoomAnchor => ({
  imageX: (scroll.left + view.x - offset.x) / displayScale,
  imageY: (scroll.top + view.y - offset.y) / displayScale,
  viewX: view.x,
  viewY: view.y,
});

/** The scroll position that puts the anchor's image point back under its view point. */
export const getScrollForAnchor = (
  anchor: ZoomAnchor,
  displayScale: number,
  offset: { x: number; y: number }
) => ({
  left: Math.max(0, Math.round(anchor.imageX * displayScale + offset.x - anchor.viewX)),
  top: Math.max(0, Math.round(anchor.imageY * displayScale + offset.y - anchor.viewY)),
});

export type ZoomShortcut = 'in' | 'out' | 'fit' | 'actual';

interface ZoomKey {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

/**
 * Zoom keys: Ctrl/Cmd + = or + zooms in, Ctrl/Cmd + − zooms out, Ctrl/Cmd + 0 and Shift + 0 go to
 * 1:1, Shift + 1 fits. Ctrl/Cmd + 1 is left alone because Chrome uses it to switch tabs.
 */
export const getZoomShortcut = (event: ZoomKey): ZoomShortcut | null => {
  if (event.altKey) return null;
  const { key, code } = event;
  if (event.ctrlKey || event.metaKey) {
    if (key === '=' || key === '+' || code === 'NumpadAdd') return 'in';
    if (key === '-' || key === '_' || code === 'NumpadSubtract') return 'out';
    if (key === '0' || code === 'Digit0' || code === 'Numpad0') return 'actual';
    return null;
  }
  if (event.shiftKey && (code === 'Digit1' || key === '!')) return 'fit';
  if (event.shiftKey && (code === 'Digit0' || key === ')')) return 'actual';
  return null;
};
