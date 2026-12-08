// Geometry of the Magnify (loupe) tool: a zoomed copy of a source region of the page, shown in a
// circular or rounded frame placed elsewhere, with an optional connector between the two. All
// values are image pixels unless a name says otherwise. Pure, so it is tested without a canvas.

import type { MagnifyFrame } from '@/types/annotation';

export type { MagnifyFrame };

export interface MagnifyGeometry {
  /** Centre of the loupe. */
  x: number;
  y: number;
  /** Half the loupe's size: the circle's radius, or half the rounded square's side. */
  radius: number;
  /** Centre of the magnified source region. */
  sourceX: number;
  sourceY: number;
  /** How many times larger the loupe shows the source. */
  zoom: number;
  frame: MagnifyFrame;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Zoom presets offered in the context bar. */
export const MAGNIFY_ZOOM_PRESETS = [2, 3, 4] as const;
export const MAGNIFY_ZOOM_MIN = 1.5;
export const MAGNIFY_ZOOM_MAX = 8;
export const DEFAULT_MAGNIFY_ZOOM = 2;
/** Corner radius of the rounded frame, as a share of its half-size. */
export const ROUNDED_FRAME_CORNER = 0.25;
/** The smallest loupe, so a click can't make an invisible one. */
export const MIN_MAGNIFY_RADIUS = 8;

export const clampMagnifyZoom = (zoom: number): number =>
  Number.isFinite(zoom)
    ? Math.min(MAGNIFY_ZOOM_MAX, Math.max(MAGNIFY_ZOOM_MIN, zoom))
    : DEFAULT_MAGNIFY_ZOOM;

/** Half the source region's size: the loupe's half-size divided by the zoom. */
export const getMagnifySourceRadius = (shape: Pick<MagnifyGeometry, 'radius' | 'zoom'>): number =>
  shape.radius / clampMagnifyZoom(shape.zoom);

/** The page region the loupe magnifies (a square; the frame clips it to a circle if round). */
export const getMagnifySourceRect = (shape: MagnifyGeometry): Rect => {
  const half = getMagnifySourceRadius(shape);
  return { x: shape.sourceX - half, y: shape.sourceY - half, width: half * 2, height: half * 2 };
};

/** The loupe's own box. */
export const getMagnifyTargetRect = (shape: MagnifyGeometry): Rect => ({
  x: shape.x - shape.radius,
  y: shape.y - shape.radius,
  width: shape.radius * 2,
  height: shape.radius * 2,
});

/** Corner radius for a frame of the given half-size. */
export const getFrameCornerRadius = (frame: MagnifyFrame, half: number): number =>
  frame === 'circle' ? half : half * ROUNDED_FRAME_CORNER;

/** Everything the loupe and its source cover together, for selection and hit bounds. */
export const getMagnifyBounds = (shape: MagnifyGeometry): Rect => {
  const source = getMagnifySourceRect(shape);
  const target = getMagnifyTargetRect(shape);
  const left = Math.min(source.x, target.x);
  const top = Math.min(source.y, target.y);
  const right = Math.max(source.x + source.width, target.x + target.width);
  const bottom = Math.max(source.y + source.height, target.y + target.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/**
 * Where a ray from a frame's centre in direction (ux, uy) (a unit vector) leaves the frame. A
 * circle is exact; a rounded square uses its square outline, which differs from the true edge
 * by under a pixel or two in the small rounded corners.
 */
export const getFrameEdgePoint = (
  center: Point,
  half: number,
  frame: MagnifyFrame,
  ux: number,
  uy: number
): Point => {
  if (frame === 'circle') return { x: center.x + ux * half, y: center.y + uy * half };
  const reach = Math.max(Math.abs(ux), Math.abs(uy));
  const t = reach > 0 ? half / reach : 0;
  return { x: center.x + ux * t, y: center.y + uy * t };
};

/**
 * The connector from the source frame's edge to the loupe's edge, as [x1, y1, x2, y2]; null
 * when the two frames touch or overlap (nothing to connect).
 */
export const getMagnifyConnector = (
  shape: MagnifyGeometry
): [number, number, number, number] | null => {
  const dx = shape.x - shape.sourceX;
  const dy = shape.y - shape.sourceY;
  const distance = Math.hypot(dx, dy);
  if (!(distance > 0)) return null;
  const ux = dx / distance;
  const uy = dy / distance;
  const sourceHalf = getMagnifySourceRadius(shape);
  const from = getFrameEdgePoint(
    { x: shape.sourceX, y: shape.sourceY },
    sourceHalf,
    shape.frame,
    ux,
    uy
  );
  const to = getFrameEdgePoint({ x: shape.x, y: shape.y }, shape.radius, shape.frame, -ux, -uy);
  // The frames overlap when the loupe's edge point is no further along the ray than the source's.
  const along = (point: Point) => (point.x - shape.sourceX) * ux + (point.y - shape.sourceY) * uy;
  if (along(to) <= along(from) + 1e-6) return null;
  return [from.x, from.y, to.x, to.y];
};

/**
 * The source region a drag selects: a square from the press corner towards the pointer, as wide
 * as the drag's longer side (corner to corner like the Rectangle tool, so it is always a square).
 */
export const getSourceFromDrag = (
  start: Point,
  end: Point
): { x: number; y: number; half: number } => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const half = Math.max(Math.abs(dx), Math.abs(dy)) / 2;
  return {
    x: start.x + (dx < 0 ? -half : half),
    y: start.y + (dy < 0 ? -half : half),
    half,
  };
};

/**
 * Where a new loupe goes: beside its source, diagonally up-right first, then up-left, down-right,
 * down-left, picking the first spot that keeps the whole loupe inside the image; if none fits,
 * the first spot moved inside the image as far as it can be.
 */
export const placeMagnifier = (
  source: Point & { half: number },
  radius: number,
  image: { width: number; height: number },
  gap: number
): Point => {
  const offset = (source.half + radius + gap) / Math.SQRT2;
  const candidates: Point[] = [
    { x: source.x + offset, y: source.y - offset },
    { x: source.x - offset, y: source.y - offset },
    { x: source.x + offset, y: source.y + offset },
    { x: source.x - offset, y: source.y + offset },
  ];
  const fits = (point: Point) =>
    point.x - radius >= 0 &&
    point.y - radius >= 0 &&
    point.x + radius <= image.width &&
    point.y + radius <= image.height;
  const chosen = candidates.find(fits) ?? candidates[0];
  const clamp = (value: number, size: number) =>
    size >= radius * 2 ? Math.min(size - radius, Math.max(radius, value)) : size / 2;
  return { x: clamp(chosen.x, image.width), y: clamp(chosen.y, image.height) };
};

/**
 * A stage-pixel rectangle in a canvas's device pixels, given the canvas transform (scale a/d and
 * offset e/f), grown outward to whole pixels and clamped to the canvas.
 */
export const toDeviceRect = (
  rect: Rect,
  transform: { a: number; d: number; e: number; f: number },
  canvas: { width: number; height: number }
): Rect => {
  const left = Math.max(0, Math.floor(rect.x * transform.a + transform.e));
  const top = Math.max(0, Math.floor(rect.y * transform.d + transform.f));
  const right = Math.min(
    canvas.width,
    Math.ceil((rect.x + rect.width) * transform.a + transform.e)
  );
  const bottom = Math.min(
    canvas.height,
    Math.ceil((rect.y + rect.height) * transform.d + transform.f)
  );
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
};

/** Source half-size, in 1x pixels, of a loupe placed with a click instead of a drag. */
export const DEFAULT_MAGNIFY_SOURCE_HALF = 30;
/** Space, in 1x pixels, between a new loupe and its source. */
export const MAGNIFY_PLACEMENT_GAP = 16;

/**
 * A new loupe for a source square: `radius = half * zoom`, kept between MIN_MAGNIFY_RADIUS and
 * half the image's shorter side, then placed beside the source with placeMagnifier. A clamped
 * radius shrinks or grows the source region (it is always radius / zoom), not the zoom.
 */
export const layoutMagnifier = (
  source: Point & { half: number },
  zoom: number,
  image: { width: number; height: number },
  resolutionScale: number
): Pick<MagnifyGeometry, 'x' | 'y' | 'radius' | 'sourceX' | 'sourceY' | 'zoom'> => {
  const clampedZoom = clampMagnifyZoom(zoom);
  // A loupe at most half the image's shorter side across, so it can still sit beside its source.
  const maxRadius = Math.max(MIN_MAGNIFY_RADIUS, Math.min(image.width, image.height) / 4);
  const radius = Math.min(maxRadius, Math.max(MIN_MAGNIFY_RADIUS, source.half * clampedZoom));
  const center = placeMagnifier(
    { x: source.x, y: source.y, half: radius / clampedZoom },
    radius,
    image,
    MAGNIFY_PLACEMENT_GAP * resolutionScale
  );
  return {
    x: center.x,
    y: center.y,
    radius,
    sourceX: source.x,
    sourceY: source.y,
    zoom: clampedZoom,
  };
};
