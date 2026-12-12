// Screen-space geometry helpers for spotlight holes.
import type { Context } from 'konva/lib/Context';
import type { SpotlightShape } from '@/types/annotation';
// Screen-space geometry of a spotlight's undimmed hole.
export const getSpotlightHole = (shape: SpotlightShape, displayScale: number) => {
  const width = Math.max(1, shape.width * displayScale);
  const height = Math.max(1, shape.height * displayScale);
  const radiusPct = (shape.cornerRadius ?? 20) / 100;
  return {
    x: shape.x * displayScale,
    y: shape.y * displayScale,
    width,
    height,
    radius: Math.max(0, (Math.min(width, height) / 2) * radiusPct),
  };
};

export const traceRoundedRect = (
  ctx: Path2D | CanvasRenderingContext2D | Context,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) => {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};
