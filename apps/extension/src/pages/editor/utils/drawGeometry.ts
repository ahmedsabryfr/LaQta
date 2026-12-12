// Geometry for drawing gestures: click-versus-drag, minimum sizes and Shift constraints.
import type { AnnotationShape } from '@/types/annotation';
import { getMagnifySourceRadius } from './magnifyGeometry';

/** A press that moves less than this, in screen pixels, is a click rather than a drag. */
export const DRAG_THRESHOLD_PX = 4;
/** Shapes drawn smaller than this, in screen pixels, are discarded as accidental. */
export const MIN_SHAPE_SIZE_PX = 4;
/** Shift snaps arrows to multiples of this angle. */
export const SNAP_ANGLE_DEG = 45;

export interface Point {
  x: number;
  y: number;
}

export const isPastDragThreshold = (start: Point, current: Point) =>
  Math.hypot(current.x - start.x, current.y - start.y) >= DRAG_THRESHOLD_PX;

/**
 * True when a freshly drawn shape is too small to have been meant: a box under 4 x 4 screen
 * pixels, a circle or ellipse under 4 pixels across either way, an arrow or line under 4 pixels
 * long, or a magnifier whose source is under 4 pixels across. Shape sizes are in image pixels;
 * `displayScale` converts them to screen pixels (it includes the zoom).
 */
export const isTooSmallToKeep = (shape: AnnotationShape, displayScale: number): boolean => {
  const scale = displayScale > 0 && Number.isFinite(displayScale) ? displayScale : 1;
  const tooSmall = (length: number) => !(Math.abs(length) * scale >= MIN_SHAPE_SIZE_PX);

  switch (shape.type) {
    case 'rect':
    case 'cover':
    case 'spotlight':
    case 'blur':
      return tooSmall(shape.width) || tooSmall(shape.height);
    case 'highlighter':
      // Boxes only; a freehand stroke is a line like the pen, and a fitted line has a size
      // from the text.
      if (shape.mode !== 'box') return false;
      return tooSmall(shape.width ?? 0) || tooSmall(shape.height ?? 0);
    case 'circle':
      return tooSmall(shape.radius * 2) || tooSmall((shape.radiusY ?? shape.radius) * 2);
    case 'magnify':
      return tooSmall(getMagnifySourceRadius(shape) * 2);
    case 'arrow':
    case 'line': {
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = shape.points;
      return tooSmall(Math.hypot(x2 - x1, y2 - y1));
    }
    default:
      return false;
  }
};

/** Shift on a box: the corner moves along the diagonal, making a square on the longer side. */
export const constrainToSquare = (start: Point, current: Point): Point => {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + (dx < 0 ? -side : side),
    y: start.y + (dy < 0 ? -side : side),
  };
};

/**
 * An ellipse drawn by its bounding box: centre and radii from the drag. Shift makes a circle on
 * the longer side (no radiusY), so a circle stays the same shape it always was.
 */
export const ellipseFromDrag = (
  start: Point,
  current: Point,
  circle: boolean
): { x: number; y: number; radius: number; radiusY?: number } => {
  const end = circle ? constrainToSquare(start, current) : current;
  const radius = Math.abs(end.x - start.x) / 2;
  const radiusY = Math.abs(end.y - start.y) / 2;
  const center = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  return circle ? { ...center, radius } : { ...center, radius, radiusY };
};

/** Shift on an arrow: keeps its length and turns it to the nearest 45-degree step. */
export const snapToAngle = (start: Point, current: Point, stepDeg = SNAP_ANGLE_DEG): Point => {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return { ...current };
  const step = (stepDeg * Math.PI) / 180;
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  // Round off float noise (cos 90deg is 6e-17) so a vertical arrow stays exactly vertical.
  const clean = (value: number) => Math.round(value * 1e12) / 1e12;
  return {
    x: start.x + clean(Math.cos(angle)) * length,
    y: start.y + clean(Math.sin(angle)) * length,
  };
};
