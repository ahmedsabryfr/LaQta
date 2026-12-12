import { describe, expect, it } from 'vitest';
import {
  calculateArrowAngle,
  calculateArrowhead,
  calculateBezierPoints,
  calculateSketchedArrowhead,
  getBezierTangentAngle,
  getDefaultControlPoint,
  getPerpendicularControlPoint,
  getSketchedArrowheadBackoff,
  isArrowStraight,
  shortenBezierEnd,
} from '@/pages/editor/utils/arrowMath';
import { clamp, makeId, toImageCoords, translateShape } from '@/pages/editor/utils/editorMath';
import {
  MIN_CROP_SIZE,
  cropAndRebaseShapes,
  createCropRectFromPoints,
  getAspectRatioValue,
  getCropHandleAtPoint,
  isPointInCropRect,
  moveCropRect,
  normalizeCropRect,
  reflowCropRectToAspect,
  resizeCropRect,
} from '@/pages/editor/utils/cropUtils';
import {
  calculateMultiImageRenderScale,
  computeMultiImageLayout,
} from '@/pages/editor/utils/multiImageLayouts';
import { getExportFitScale } from '@/pages/editor/utils/exportComposer';
import {
  MAX_COMPOSED_IMAGE_DIMENSION,
  MAX_COMPOSED_IMAGE_PIXELS,
  MAX_CANVAS_SIDE,
  MAX_CANVAS_AREA,
} from '@/shared/canvasLimits';
import type {
  AnnotationShape,
  MultiImageCompositionSettings,
  MultiImageItem,
} from '@/types/annotation';

describe('editorMath', () => {
  it('clamps values into a range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(50, 0, 10)).toBe(10);
  });

  it('creates distinct shape ids', () => {
    expect(makeId()).toMatch(/^shape_\d+_[a-z0-9]+$/);
    expect(makeId()).not.toBe(makeId());
  });

  it('converts display coordinates to image coordinates', () => {
    expect(toImageCoords({ x: 100, y: 50 }, 0.5)).toEqual({ x: 200, y: 100 });
  });

  it('translates point-based and positioned shapes', () => {
    expect(translateShape({ points: [0, 0, 10, 10], controlPoint: { x: 5, y: 5 } }, 3, 4)).toEqual({
      points: [3, 4, 13, 14],
      controlPoint: { x: 8, y: 9 },
    });
    expect(translateShape({ x: 1, y: 2 }, 10, 20)).toEqual({ x: 11, y: 22 });
    expect(translateShape({}, 1, 1)).toEqual({ x: 1, y: 1 });
  });
});

describe('arrowMath', () => {
  it('samples a bezier curve from start to end', () => {
    const points = calculateBezierPoints(0, 0, 50, 100, 100, 0, 4);
    expect(points).toHaveLength(10);
    expect(points.slice(0, 2)).toEqual([0, 0]);
    expect(points.slice(-2)).toEqual([100, 0]);
    expect(points[4]).toBeCloseTo(50);
    expect(points[5]).toBeCloseTo(50);
  });

  it('stops early with tMax', () => {
    const points = calculateBezierPoints(0, 0, 0, 0, 100, 0, 2, 0.5);
    expect(points[points.length - 2]).toBeCloseTo(25);
  });

  it('computes the angle of the last segment', () => {
    expect(calculateArrowAngle([0, 0, 10, 0])).toBe(0);
    expect(calculateArrowAngle([0, 0, 0, 10])).toBeCloseTo(Math.PI / 2);
    expect(calculateArrowAngle([0, 0])).toBe(0);
  });

  it('builds a symmetric arrowhead behind the tip', () => {
    const [tipX, tipY, leftX, leftY, rightX, rightY] = calculateArrowhead(100, 0, 0, 10);
    expect([tipX, tipY]).toEqual([100, 0]);
    expect(leftX).toBeCloseTo(rightX);
    expect(leftY).toBeCloseTo(-rightY);
    expect(leftX).toBeLessThan(100);
  });

  it('returns midpoint and perpendicular control points', () => {
    expect(getDefaultControlPoint(0, 0, 10, 20)).toEqual({ x: 5, y: 10 });
    expect(getPerpendicularControlPoint(0, 0, 10, 0, 4)).toEqual({ x: 5, y: 4 });
    expect(getPerpendicularControlPoint(2, 2, 2, 2, 9)).toEqual({ x: 2, y: 2 });
  });

  it('detects effectively straight arrows', () => {
    expect(isArrowStraight(5, 5, 0, 0, 10, 10)).toBe(true);
    expect(isArrowStraight(5, 30, 0, 0, 10, 10)).toBe(false);
    expect(isArrowStraight(5, 9, 0, 0, 10, 10, 10)).toBe(true);
  });

  it('computes bezier tangent angles', () => {
    expect(getBezierTangentAngle(0, 0, 0, 5, 0, 10, 0)).toBe(0);
    expect(getBezierTangentAngle(1, 0, 0, 0, 5, 0, 10)).toBeCloseTo(Math.PI / 2);
  });

  it('shortens a bezier end by the requested offset', () => {
    const shortened = shortenBezierEnd(0, 0, 50, 0, 100, 0, 10);
    expect(shortened.x).toBeGreaterThan(85);
    expect(shortened.x).toBeLessThan(95);
    expect(shortened.t).toBeGreaterThan(0.85);
    expect(shortened.t).toBeLessThan(0.95);
    expect(shortenBezierEnd(0, 0, 5, 0, 10, 0, 500)).toEqual({ x: 0, y: 0, t: 0 });
  });

  it('computes sketched arrowhead wings and backoff', () => {
    const { left, right } = calculateSketchedArrowhead(100, 0, 0, 10);
    expect(left.slice(0, 2)).toEqual([100, 0]);
    expect(right.slice(0, 2)).toEqual([100, 0]);
    expect(left[2]).toBeCloseTo(right[2]);
    expect(getSketchedArrowheadBackoff(10)).toBeCloseTo(11 * Math.cos(Math.PI / 5));
  });
});

describe('cropUtils', () => {
  const image = { width: 1000, height: 800 };

  it('maps aspect presets to ratios', () => {
    expect(getAspectRatioValue('1:1', image)).toBe(1);
    expect(getAspectRatioValue('16:9', image)).toBeCloseTo(16 / 9);
    expect(getAspectRatioValue('original', image)).toBe(1.25);
    expect(getAspectRatioValue('original', { width: 0, height: 0 })).toBeNull();
    expect(getAspectRatioValue('free', image)).toBeNull();
  });

  it('creates a free-form rect from two points', () => {
    expect(createCropRectFromPoints(100, 100, 300, 250, null, image)).toEqual({
      x: 100,
      y: 100,
      width: 200,
      height: 150,
    });
    expect(createCropRectFromPoints(300, 250, 100, 100, null, image)).toEqual({
      x: 100,
      y: 100,
      width: 200,
      height: 150,
    });
  });

  it('keeps the aspect ratio and stays inside the image', () => {
    const rect = createCropRectFromPoints(0, 0, 400, 10, 1, image);
    expect(rect.width).toBeCloseTo(rect.height);
    const clipped = createCropRectFromPoints(900, 700, 5000, 5000, null, image);
    expect(clipped.x + clipped.width).toBeLessThanOrEqual(image.width);
    expect(clipped.y + clipped.height).toBeLessThanOrEqual(image.height);
  });

  it('enforces the minimum crop size', () => {
    const rect = createCropRectFromPoints(50, 50, 51, 51, null, image);
    expect(rect.width).toBe(MIN_CROP_SIZE);
    expect(rect.height).toBe(MIN_CROP_SIZE);
  });

  it('moves a rect without leaving the image', () => {
    const rect = { x: 100, y: 100, width: 200, height: 100 };
    expect(moveCropRect(rect, 50, -500, image)).toEqual({ x: 150, y: 0, width: 200, height: 100 });
    expect(moveCropRect(rect, 5000, 5000, image)).toEqual({
      x: 800,
      y: 700,
      width: 200,
      height: 100,
    });
  });

  it('finds handles and hit-tests points', () => {
    const rect = { x: 100, y: 100, width: 200, height: 100 };
    expect(getCropHandleAtPoint(rect, 102, 98, 5)).toBe('nw');
    expect(getCropHandleAtPoint(rect, 300, 200, 5)).toBe('se');
    expect(getCropHandleAtPoint(rect, 200, 150, 5)).toBeNull();
    expect(isPointInCropRect(rect, 200, 150)).toBe(true);
    expect(isPointInCropRect(rect, 301, 150)).toBe(false);
  });

  it('resizes from the opposite anchor', () => {
    const rect = { x: 100, y: 100, width: 200, height: 100 };
    expect(resizeCropRect(rect, 'se', 400, 300, null, image)).toEqual({
      x: 100,
      y: 100,
      width: 300,
      height: 200,
    });
    expect(resizeCropRect(rect, 'nw', 50, 50, null, image)).toEqual({
      x: 50,
      y: 50,
      width: 250,
      height: 150,
    });
  });

  it('normalizes rects that overflow the image', () => {
    expect(normalizeCropRect({ x: -10, y: -10, width: 5000, height: 5000 }, image)).toEqual({
      x: 0,
      y: 0,
      width: 1000,
      height: 800,
    });
  });

  it('reflows a rect to a new aspect ratio around its center', () => {
    const rect = reflowCropRectToAspect({ x: 100, y: 100, width: 200, height: 200 }, 2, image);
    expect(rect.width / rect.height).toBeCloseTo(2);
    expect(rect.x + rect.width / 2).toBeCloseTo(200);
    expect(reflowCropRectToAspect({ x: 0, y: 0, width: 50, height: 50 }, -1, image)).toEqual({
      x: 0,
      y: 0,
      width: 50,
      height: 50,
    });
  });

  it('rebases shapes into the crop and drops shapes outside it', () => {
    const shapes = [
      { id: 'a', type: 'rect', x: 150, y: 150, width: 100, height: 100 },
      { id: 'b', type: 'rect', x: 600, y: 600, width: 50, height: 50 },
      { id: 'c', type: 'circle', x: 200, y: 200, radius: 20 },
    ] as unknown as AnnotationShape[];
    const result = cropAndRebaseShapes(shapes, { x: 100, y: 100, width: 300, height: 300 });
    expect(result.map((shape) => shape.id)).toEqual(['a', 'c']);
    expect(result[0]).toMatchObject({ x: 50, y: 50, width: 100, height: 100 });
    expect(result[1]).toMatchObject({ x: 100, y: 100 });
  });

  it('clips shapes that straddle the crop edge', () => {
    const shapes = [
      { id: 'a', type: 'rect', x: 50, y: 50, width: 100, height: 100 },
    ] as unknown as AnnotationShape[];
    const [clipped] = cropAndRebaseShapes(shapes, { x: 100, y: 100, width: 300, height: 300 });
    expect(clipped).toMatchObject({ x: 0, y: 0, width: 50, height: 50 });
  });
});

describe('multi-image layouts', () => {
  const makeItem = (id: string, width: number, height: number): MultiImageItem => ({
    id,
    objectUrl: `blob:${id}`,
    previewUrl: `blob:${id}`,
    mime: 'image/png',
    width,
    height,
    source: 'file',
  });
  const settings = (layout: MultiImageCompositionSettings['layout']) => ({
    layout,
    numberingEnabled: false,
    gap: 16,
    padding: 24,
    background: '#fff',
    cardRadius: 8,
    cardShadow: false,
    targetWidth: 1200,
  });

  it('stacks vertically in a single column', () => {
    const layout = computeMultiImageLayout(
      [makeItem('a', 800, 600), makeItem('b', 800, 600)],
      settings('vertical-stack')
    );
    expect(layout.items).toHaveLength(2);
    expect(layout.items[0].cardRect.x).toBe(layout.items[1].cardRect.x);
    expect(layout.items[1].cardRect.y).toBeGreaterThan(layout.items[0].cardRect.y);
    expect(layout.canvasWidth).toBeGreaterThanOrEqual(1200);
  });

  it('places a grid-2 layout in two columns', () => {
    const layout = computeMultiImageLayout(
      [makeItem('a', 800, 600), makeItem('b', 800, 600), makeItem('c', 800, 600)],
      settings('grid-2')
    );
    expect(layout.items[1].cardRect.x).toBeGreaterThan(layout.items[0].cardRect.x);
    expect(layout.items[1].cardRect.y).toBe(layout.items[0].cardRect.y);
    expect(layout.items[2].cardRect.y).toBeGreaterThan(layout.items[0].cardRect.y);
  });

  it('gives the hero layout a full-width first card', () => {
    const layout = computeMultiImageLayout(
      [makeItem('a', 800, 600), makeItem('b', 400, 300), makeItem('c', 400, 300)],
      settings('hero')
    );
    expect(layout.items[0].cardRect.width).toBeGreaterThan(layout.items[1].cardRect.width);
  });

  it('keeps every image contained inside its card', () => {
    const layout = computeMultiImageLayout(
      [makeItem('a', 3000, 400), makeItem('b', 300, 3000)],
      settings('auto-grid')
    );
    for (const { cardRect, imageRect } of layout.items) {
      expect(imageRect.x).toBeGreaterThanOrEqual(cardRect.x - 1e-6);
      expect(imageRect.y).toBeGreaterThanOrEqual(cardRect.y - 1e-6);
      expect(imageRect.x + imageRect.width).toBeLessThanOrEqual(cardRect.x + cardRect.width + 1e-6);
      expect(imageRect.y + imageRect.height).toBeLessThanOrEqual(
        cardRect.y + cardRect.height + 1e-6
      );
    }
  });

  it('handles an empty item list', () => {
    const layout = computeMultiImageLayout([], settings('auto-grid'));
    expect(layout.items).toEqual([]);
    expect(layout.canvasWidth).toBeGreaterThan(0);
    expect(layout.canvasHeight).toBeGreaterThan(0);
  });

  it('raises the width floor to 640', () => {
    const layout = computeMultiImageLayout([makeItem('a', 100, 100)], {
      ...settings('vertical-stack'),
      targetWidth: 100,
    });
    expect(layout.canvasWidth).toBeGreaterThanOrEqual(640);
  });

  it('renders at source density when limits allow it', () => {
    const item = makeItem('a', 1000, 500);
    const result = calculateMultiImageRenderScale(500, 250, [
      {
        item,
        cardRect: { x: 0, y: 0, width: 500, height: 250 },
        imageRect: { x: 0, y: 0, width: 500, height: 250 },
      },
    ]);
    expect(result.desiredScale).toBe(2);
    expect(result.scale).toBe(2);
    expect(result.wasDownscaled).toBe(false);
  });

  it('downscales boards that exceed the pixel or dimension ceilings', () => {
    const item = makeItem('a', 100_000, 100_000);
    const rect = { x: 0, y: 0, width: 5000, height: 5000 };
    const result = calculateMultiImageRenderScale(5000, 5000, [
      { item, cardRect: rect, imageRect: rect },
    ]);
    expect(result.wasDownscaled).toBe(true);
    expect(result.wasDownscaledForPixelLimit).toBe(true);
    expect(5000 * result.scale * 5000 * result.scale).toBeLessThanOrEqual(
      MAX_COMPOSED_IMAGE_PIXELS * 1.0001
    );
    expect(5000 * result.scale).toBeLessThanOrEqual(MAX_COMPOSED_IMAGE_DIMENSION);
  });
});

describe('getExportFitScale', () => {
  it('returns 1 for canvases within limits', () => {
    expect(getExportFitScale(1920, 1080)).toBe(1);
  });

  it('shrinks canvases beyond the dimension limit', () => {
    expect(getExportFitScale(MAX_CANVAS_SIDE * 2, 100)).toBeCloseTo(0.5);
  });

  it('shrinks canvases beyond the pixel limit', () => {
    const w = 16_384;
    const h = 16_384;
    const scale = getExportFitScale(w, h);
    expect(scale).toBeLessThan(1);
    expect(w * scale * h * scale).toBeLessThanOrEqual(MAX_CANVAS_AREA * 1.0001);
  });

  it('treats non-positive sizes as one pixel', () => {
    expect(getExportFitScale(0, -4)).toBe(1);
  });
});
