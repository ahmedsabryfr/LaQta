// Axis-aligned bounds of a shape in image pixels, for marquee selection, alignment and the
// multi-selection box. Pure: text is measured by a function the caller passes (the editor
// measures it with the canvas), with a font-size estimate as the fallback.
import type { AnnotationShape, TextShape } from '@/types/annotation';
import { TEXT_LINE_HEIGHT } from './textMeasure';
import { getMagnifyBounds } from './magnifyGeometry';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ShapeBoundsOptions {
  /**
   * The text's box relative to its origin (x, y), before rotation. Null falls back to the
   * estimate. Label and note presets draw a box around the text, so x and y may be negative.
   */
  measureText?: (shape: TextShape) => Bounds | null;
}

const fromEdges = (left: number, top: number, right: number, bottom: number): Bounds => ({
  x: Math.min(left, right),
  y: Math.min(top, bottom),
  width: Math.abs(right - left),
  height: Math.abs(bottom - top),
});

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** The box around a flat [x, y, ...] list, grown by `pad` on every side; null when empty. */
const boundsOfPoints = (points: readonly number[] | undefined, pad: number): Bounds | null => {
  if (!points || points.length < 2) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (let i = 0; i + 1 < points.length; i += 2) {
    left = Math.min(left, points[i]);
    right = Math.max(right, points[i]);
    top = Math.min(top, points[i + 1]);
    bottom = Math.max(bottom, points[i + 1]);
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  return fromEdges(left - pad, top - pad, right + pad, bottom + pad);
};

const boundsOfBox = (shape: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}): Bounds | null => {
  if (!isNumber(shape.x) || !isNumber(shape.y)) return null;
  const width = isNumber(shape.width) ? shape.width : 0;
  const height = isNumber(shape.height) ? shape.height : 0;
  return fromEdges(shape.x, shape.y, shape.x + width, shape.y + height);
};

const boundsOfCircle = (x: number, y: number, radius: number): Bounds =>
  fromEdges(x - radius, y - radius, x + radius, y + radius);

/** A rough text box from the font size, for when nothing can measure the text. */
export const estimateTextBox = (shape: TextShape): Bounds => {
  const lines = (shape.text || ' ').split('\n');
  const longest = Math.max(1, ...lines.map((line) => line.length));
  const width =
    isNumber(shape.width) && shape.width > 0 ? shape.width : longest * shape.fontSize * 0.6;
  const height =
    isNumber(shape.height) && shape.height > 0
      ? shape.height
      : lines.length * shape.fontSize * TEXT_LINE_HEIGHT;
  return { x: 0, y: 0, width, height };
};

/** The text box turned by the text's rotation around its origin, as an axis-aligned box. */
const boundsOfText = (shape: TextShape, options: ShapeBoundsOptions): Bounds => {
  const local = options.measureText?.(shape) ?? estimateTextBox(shape);
  const rotation = ((shape.rotation ?? 0) * Math.PI) / 180;
  if (!rotation) {
    return {
      x: shape.x + local.x,
      y: shape.y + local.y,
      width: local.width,
      height: local.height,
    };
  }
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const corners = [
    [local.x, local.y],
    [local.x + local.width, local.y],
    [local.x, local.y + local.height],
    [local.x + local.width, local.y + local.height],
  ].flatMap(([cx, cy]) => [shape.x + cx * cos - cy * sin, shape.y + cx * sin + cy * cos]);
  return boundsOfPoints(corners, 0) ?? { x: shape.x, y: shape.y, width: 0, height: 0 };
};

/** Bounds of a shape type this file doesn't know yet: its points, its circle, or its box. */
const boundsOfUnknown = (shape: Record<string, unknown>): Bounds | null => {
  if (Array.isArray(shape.points)) {
    const pad = isNumber(shape.strokeWidth) ? shape.strokeWidth / 2 : 0;
    return boundsOfPoints(shape.points as number[], pad);
  }
  if (isNumber(shape.radius) && isNumber(shape.x) && isNumber(shape.y)) {
    return boundsOfCircle(shape.x, shape.y, shape.radius);
  }
  return boundsOfBox(shape as { x?: number; y?: number; width?: number; height?: number });
};

/** The shape's bounds in image pixels, or null when it has no usable geometry. */
export const getShapeBounds = (
  shape: AnnotationShape,
  options: ShapeBoundsOptions = {}
): Bounds | null => {
  switch (shape.type) {
    case 'rect':
    case 'blur':
    case 'cover':
    case 'spotlight':
      return boundsOfBox(shape);
    case 'circle': {
      // Stored by its centre; an ellipse has its own vertical radius.
      const radiusY = shape.radiusY ?? shape.radius;
      return fromEdges(
        shape.x - shape.radius,
        shape.y - radiusY,
        shape.x + shape.radius,
        shape.y + radiusY
      );
    }
    case 'callout':
      return boundsOfCircle(shape.x, shape.y, shape.radius);
    case 'line':
      return boundsOfPoints(shape.points, (shape.strokeWidth ?? 0) / 2);
    case 'magnify': {
      // The loupe and its source together, so moving or aligning one moves the whole thing.
      const box = getMagnifyBounds(shape);
      const pad = (shape.strokeWidth ?? 0) / 2;
      return fromEdges(box.x - pad, box.y - pad, box.x + box.width + pad, box.y + box.height + pad);
    }
    case 'arrow': {
      // A quadratic curve stays inside the box of its ends and control point. The head reaches
      // about a stroke width past the shaft on each side.
      const points = [...shape.points];
      if (shape.controlPoint) points.push(shape.controlPoint.x, shape.controlPoint.y);
      return boundsOfPoints(points, (shape.strokeWidth ?? 0) * 1.5);
    }
    case 'pen':
      return boundsOfPoints(shape.points, (shape.strokeWidth ?? 0) / 2);
    case 'highlighter':
      if (shape.mode === 'freehand') {
        return boundsOfPoints(shape.points, (shape.strokeWidth ?? 18) / 2);
      }
      return boundsOfBox(shape);
    case 'text':
      return boundsOfText(shape, options);
    default:
      return boundsOfUnknown(shape as unknown as Record<string, unknown>);
  }
};

/** The smallest box holding every given box; null when there is none. */
export const unionBounds = (list: ReadonlyArray<Bounds | null | undefined>): Bounds | null => {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const bounds of list) {
    if (!bounds) continue;
    left = Math.min(left, bounds.x);
    top = Math.min(top, bounds.y);
    right = Math.max(right, bounds.x + bounds.width);
    bottom = Math.max(bottom, bounds.y + bounds.height);
  }
  if (!Number.isFinite(left)) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/** True when the boxes overlap or touch. */
export const boundsIntersect = (a: Bounds, b: Bounds): boolean =>
  a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
