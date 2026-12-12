export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const makeId = () => `shape_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export const toImageCoords = (point: { x: number; y: number }, displayScale: number) => ({
  x: point.x / displayScale,
  y: point.y / displayScale,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const translateShape = (shape: any, dx: number, dy: number): any => {
  if (shape.points?.length) {
    const points = shape.points.map((value: number, index: number) =>
      index % 2 === 0 ? value + dx : value + dy
    );
    const next = { ...shape, points };
    if (shape.controlPoint) {
      next.controlPoint = {
        x: shape.controlPoint.x + dx,
        y: shape.controlPoint.y + dy,
      };
    }
    return next;
  }
  const next = { ...shape, x: (shape.x ?? 0) + dx, y: (shape.y ?? 0) + dy };
  // A magnifier moves with its source, so it keeps showing the same thing.
  if (typeof shape.sourceX === 'number' && typeof shape.sourceY === 'number') {
    next.sourceX = shape.sourceX + dx;
    next.sourceY = shape.sourceY + dy;
  }
  return next;
};

/**
 * Moves a shape by (dx, dy) image pixels. A blur or pixelate box stays on whole image pixels
 * (see snapRedactionBox), so the export changes exactly the pixels the box shows.
 */
export const moveShape = <T extends { type: string }>(shape: T, dx: number, dy: number): T => {
  const moved = translateShape(shape, dx, dy);
  if (shape.type !== 'blur') return moved;
  return { ...moved, x: Math.round(moved.x), y: Math.round(moved.y) };
};
