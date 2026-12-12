import { describe, expect, it } from 'vitest';
import {
  MAGNIFY_ZOOM_MAX,
  MAGNIFY_ZOOM_MIN,
  clampMagnifyZoom,
  getFrameEdgePoint,
  getMagnifyBounds,
  getMagnifyConnector,
  getMagnifySourceRect,
  getMagnifyTargetRect,
  getSourceFromDrag,
  placeMagnifier,
  toDeviceRect,
  type MagnifyGeometry,
} from '@/pages/editor/utils/magnifyGeometry';

const loupe = (overrides: Partial<MagnifyGeometry> = {}): MagnifyGeometry => ({
  x: 300,
  y: 100,
  radius: 60,
  sourceX: 100,
  sourceY: 100,
  zoom: 3,
  frame: 'circle',
  ...overrides,
});

describe('magnify geometry', () => {
  it('magnifies a source region the loupe size divided by the zoom', () => {
    expect(getMagnifySourceRect(loupe())).toEqual({ x: 80, y: 80, width: 40, height: 40 });
    expect(getMagnifyTargetRect(loupe())).toEqual({ x: 240, y: 40, width: 120, height: 120 });
    const source = getMagnifySourceRect(loupe({ zoom: 2 }));
    expect(source.width * 2).toBe(120);
  });

  it('keeps the zoom in range', () => {
    expect(clampMagnifyZoom(0.5)).toBe(MAGNIFY_ZOOM_MIN);
    expect(clampMagnifyZoom(100)).toBe(MAGNIFY_ZOOM_MAX);
    expect(clampMagnifyZoom(Number.NaN)).toBe(2);
    expect(clampMagnifyZoom(3)).toBe(3);
  });

  it('covers the source and the loupe in its bounds', () => {
    expect(getMagnifyBounds(loupe())).toEqual({ x: 80, y: 40, width: 280, height: 120 });
  });

  it('connects the two frames edge to edge', () => {
    const connector = getMagnifyConnector(loupe());
    expect(connector).not.toBeNull();
    const [x1, y1, x2, y2] = connector!;
    expect(x1).toBeCloseTo(120);
    expect(y1).toBeCloseTo(100);
    expect(x2).toBeCloseTo(240);
    expect(y2).toBeCloseTo(100);
  });

  it('draws no connector when the frames overlap', () => {
    expect(getMagnifyConnector(loupe({ x: 150 }))).toBeNull();
    expect(getMagnifyConnector(loupe({ x: 100, y: 100 }))).toBeNull();
  });

  it('meets a rounded frame on its square outline', () => {
    const diagonal = Math.SQRT1_2;
    const point = getFrameEdgePoint({ x: 0, y: 0 }, 10, 'rounded', diagonal, diagonal);
    expect(point.x).toBeCloseTo(10);
    expect(point.y).toBeCloseTo(10);
    const round = getFrameEdgePoint({ x: 0, y: 0 }, 10, 'circle', diagonal, diagonal);
    expect(Math.hypot(round.x, round.y)).toBeCloseTo(10);
  });

  it('reads the source square corner to corner from a drag in any direction', () => {
    expect(getSourceFromDrag({ x: 50, y: 50 }, { x: 70, y: 40 })).toEqual({
      x: 60,
      y: 40,
      half: 10,
    });
    expect(getSourceFromDrag({ x: 50, y: 50 }, { x: 20, y: 90 })).toEqual({
      x: 30,
      y: 70,
      half: 20,
    });
    expect(getSourceFromDrag({ x: 50, y: 50 }, { x: 50, y: 50 })).toEqual({
      x: 50,
      y: 50,
      half: 0,
    });
  });

  it('places a new loupe beside its source, inside the image', () => {
    const image = { width: 1000, height: 600 };
    const placed = placeMagnifier({ x: 200, y: 300, half: 20 }, 60, image, 20);
    expect(placed.x).toBeGreaterThan(200);
    expect(placed.y).toBeLessThan(300);
    // Near the top-right corner it flips to a spot that fits.
    const corner = placeMagnifier({ x: 980, y: 20, half: 10 }, 60, image, 20);
    expect(corner.x + 60).toBeLessThanOrEqual(1000);
    expect(corner.y - 60).toBeGreaterThanOrEqual(0);
    expect(corner.x).toBeLessThan(980);
    expect(corner.y).toBeGreaterThan(20);
    // An image smaller than the loupe centres it.
    expect(placeMagnifier({ x: 10, y: 10, half: 5 }, 60, { width: 80, height: 80 }, 10)).toEqual({
      x: 40,
      y: 40,
    });
  });

  it('maps a stage rect to whole device pixels inside the canvas', () => {
    const transform = { a: 2, d: 2, e: 0, f: 0 };
    expect(
      toDeviceRect({ x: 10.2, y: 5.6, width: 20, height: 10 }, transform, {
        width: 100,
        height: 100,
      })
    ).toEqual({
      x: 20,
      y: 11,
      width: 41,
      height: 21,
    });
    expect(
      toDeviceRect({ x: -5, y: 40, width: 20, height: 20 }, transform, { width: 60, height: 90 })
    ).toEqual({
      x: 0,
      y: 80,
      width: 30,
      height: 10,
    });
  });
});
