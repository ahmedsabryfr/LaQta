import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MIN_CROP_SIZE,
  cropAndRebaseShapes,
  createCropRectFromPoints,
  moveCropRect,
  reflowCropRectToAspect,
  resizeCropRect,
  snapCropRect,
} from '@/pages/editor/utils/cropUtils';
import { translateShape } from '@/pages/editor/utils/editorMath';
import { getSpotlightHole, traceRoundedRect } from '@/pages/editor/stage/shapes/spotlightGeometry';
import {
  getMinimapGeometry,
  getStageCursor,
  getScrollForMinimapPoint,
  getStepNumberTarget,
} from '@/pages/editor/utils/editorViewState';
import { getSampleBounds } from '@/pages/editor/utils/colorSampling';
import { trimCropKeyframes, disposeRemovedKeyframes } from '@/pages/editor/utils/imageKeyframes';
import type { ImageKeyframe } from '@/pages/editor/utils/imageKeyframes';
import type { AnnotationShape, ImageSnapshot } from '@/types/annotation';

const crop = { x: 100, y: 100, width: 300, height: 200 };
const rebase = (shape: Record<string, unknown>) =>
  cropAndRebaseShapes([{ id: 's', ...shape } as unknown as AnnotationShape], crop);

describe('cropAndRebaseShapes per shape type', () => {
  it.each(['rect', 'cover', 'spotlight', 'blur'])('%s: rebases and clips to the crop', (type) => {
    const [out] = rebase({ type, x: 50, y: 150, width: 100, height: 100 });
    expect(out).toMatchObject({ x: 0, y: 50, width: 50, height: 100 });
  });

  it.each(['rect', 'cover', 'spotlight', 'blur'])(
    '%s: drops a shape that only touches the crop edge',
    (type) => {
      expect(rebase({ type, x: 0, y: 0, width: 100, height: 100 })).toEqual([]);
    }
  );

  it.each(['line', 'underline', 'box'])('highlighter %s mode is clipped like a rect', (mode) => {
    const [out] = rebase({
      type: 'highlighter',
      mode,
      x: 350,
      y: 120,
      width: 100,
      height: 20,
    });
    expect(out).toMatchObject({ x: 250, y: 20, width: 50, height: 20 });
  });

  it('a box highlighter without a size falls back to the default size', () => {
    const [out] = rebase({ type: 'highlighter', mode: 'box', x: 150, y: 150 });
    expect(out).toMatchObject({ x: 50, y: 50, width: 1, height: 1 });
  });

  it('highlighter freehand mode translates its points', () => {
    const [out] = rebase({ type: 'highlighter', mode: 'freehand', points: [150, 150, 250, 150] });
    expect((out as { points: number[] }).points).toEqual([50, 50, 150, 50]);
  });

  it('pen: translates points, clamps stray ones into the crop and drops fully outside strokes', () => {
    const [out] = rebase({ type: 'pen', points: [90, 150, 200, 150] });
    expect((out as { points: number[] }).points).toEqual([0, 50, 100, 50]);
    expect(rebase({ type: 'pen', points: [0, 0, 50, 50] })).toEqual([]);
  });

  it('pen: drops a stroke that collapses to a single point after clamping', () => {
    // both points outside on the same side -> clamped onto one spot
    expect(rebase({ type: 'pen', points: [500, 150, 520, 150] })).toEqual([]);
  });

  it('arrow: rebases points and its control point', () => {
    const [out] = rebase({
      type: 'arrow',
      points: [150, 150, 300, 250],
      controlPoint: { x: 200, y: 120 },
    });
    expect(out).toMatchObject({ points: [50, 50, 200, 150], controlPoint: { x: 100, y: 20 } });
  });

  it('arrow: keeps a null control point null', () => {
    const [out] = rebase({ type: 'arrow', points: [150, 150, 300, 250], controlPoint: null });
    expect((out as { controlPoint: unknown }).controlPoint).toBeNull();
  });

  it.each(['circle', 'callout'])(
    '%s: kept when its bounds overlap the crop, dropped otherwise',
    (type) => {
      const [out] = rebase({ type, x: 200, y: 200, radius: 30 });
      expect(out).toMatchObject({ x: 100, y: 100 });
      expect(rebase({ type, x: 20, y: 20, radius: 30 })).toEqual([]);
    }
  );

  // SUSPECTED BUG (cropUtils.ts): circle/callout centers are clamped into the crop, so a shape
  // whose center lies outside but whose body overlaps the crop is visibly shifted (a circle at
  // x=95 with crop.x=100 ends up centered at 0 instead of -5). Expected: keep the true offset.
  it.skip('circle partially outside the crop keeps its true (negative) center', () => {
    const [out] = rebase({ type: 'circle', x: 95, y: 200, radius: 30 });
    expect(out).toMatchObject({ x: -5, y: 100 });
  });

  it('text with a box is clipped to the crop', () => {
    const [out] = rebase({ type: 'text', x: 50, y: 120, width: 100, height: 40 });
    expect(out).toMatchObject({ x: 0, y: 20, width: 50, height: 40 });
    expect(rebase({ type: 'text', x: 0, y: 0, width: 50, height: 40 })).toEqual([]);
  });

  it('text without a box is kept by its anchor point only', () => {
    const [out] = rebase({ type: 'text', x: 150, y: 150, width: null, height: null });
    expect(out).toMatchObject({ x: 50, y: 50 });
    expect(rebase({ type: 'text', x: 50, y: 150 })).toEqual([]);
    expect(rebase({ type: 'text', x: 150, y: 450 })).toEqual([]);
  });

  it('preserves ids, extra props and order, and does not mutate its input', () => {
    const input = [
      { id: 'a', type: 'rect', x: 150, y: 150, width: 10, height: 10, stroke: 'red' },
      { id: 'b', type: 'circle', x: 200, y: 200, radius: 5, stroke: 'blue' },
    ] as unknown as AnnotationShape[];
    const snapshot = JSON.stringify(input);
    const out = cropAndRebaseShapes(input, crop);
    expect(out.map((s) => s.id)).toEqual(['a', 'b']);
    expect(out[0]).toMatchObject({ stroke: 'red' });
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('returns an empty list for no shapes', () => {
    expect(cropAndRebaseShapes([], crop)).toEqual([]);
  });
});

describe('crop rect edge cases', () => {
  const image = { width: 1000, height: 800 };

  it('keeps a zero-length drag with an aspect ratio at a valid minimum-size rect', () => {
    const rect = createCropRectFromPoints(100, 100, 100, 100, 2, image);
    expect(rect.width).toBeGreaterThanOrEqual(MIN_CROP_SIZE);
    expect(rect.height).toBeGreaterThanOrEqual(MIN_CROP_SIZE);
    expect(rect.x + rect.width).toBeLessThanOrEqual(image.width);
  });

  it('clamps a drag that leaves the image on every side', () => {
    const rect = createCropRectFromPoints(900, 700, 5000, 5000, null, image);
    expect(rect.x + rect.width).toBeLessThanOrEqual(1000);
    expect(rect.y + rect.height).toBeLessThanOrEqual(800);
    const rect2 = createCropRectFromPoints(100, 100, -500, -500, null, image);
    expect(rect2.x).toBeGreaterThanOrEqual(0);
    expect(rect2.y).toBeGreaterThanOrEqual(0);
  });

  it('keeps the requested aspect ratio when dragging up and to the left', () => {
    const rect = createCropRectFromPoints(500, 500, 300, 480, 2, image);
    expect(rect.width / rect.height).toBeCloseTo(2, 5);
  });

  it('resizing from each corner keeps the opposite corner fixed', () => {
    const start = { x: 100, y: 100, width: 200, height: 100 };
    const nw = resizeCropRect(start, 'nw', 50, 60, null, image);
    expect(nw).toMatchObject({ x: 50, y: 60, width: 250, height: 140 });
    const se = resizeCropRect(start, 'se', 400, 300, null, image);
    expect(se).toMatchObject({ x: 100, y: 100, width: 300, height: 200 });
    const ne = resizeCropRect(start, 'ne', 350, 40, null, image);
    expect(ne).toMatchObject({ x: 100, y: 40, width: 250, height: 160 });
    const sw = resizeCropRect(start, 'sw', 60, 250, null, image);
    expect(sw).toMatchObject({ x: 60, y: 100, width: 240, height: 150 });
  });

  it('dragging a handle across the anchor flips the rect instead of going negative', () => {
    const start = { x: 100, y: 100, width: 200, height: 100 };
    const flipped = resizeCropRect(start, 'se', 20, 20, null, image);
    expect(flipped.width).toBeGreaterThan(0);
    expect(flipped.height).toBeGreaterThan(0);
    expect(flipped.x).toBeLessThan(100);
  });

  it('moveCropRect handles a rect as large as the image', () => {
    expect(moveCropRect({ x: 0, y: 0, width: 1000, height: 800 }, 50, 50, image)).toMatchObject({
      x: 0,
      y: 0,
    });
  });

  it('reflow ignores invalid ratios and tolerates a zero-size image', () => {
    const rect = { x: 10, y: 10, width: 100, height: 100 };
    expect(reflowCropRectToAspect(rect, Number.NaN, image)).toEqual(rect);
    expect(reflowCropRectToAspect(rect, -1, image)).toEqual(rect);
    expect(reflowCropRectToAspect(rect, 2, { width: 0, height: 0 })).toBe(rect);
  });

  it('reflow never grows past the image', () => {
    const out = reflowCropRectToAspect({ x: 0, y: 0, width: 1000, height: 800 }, 4, image);
    expect(out.width).toBeLessThanOrEqual(1000);
    expect(out.height).toBeLessThanOrEqual(800);
    expect(out.width / out.height).toBeCloseTo(4, 3);
  });
});

describe('crop rect pixel snapping', () => {
  const image = { width: 2880, height: 1800 };
  const isWhole = (rect: { x: number; y: number; width: number; height: number }) =>
    [rect.x, rect.y, rect.width, rect.height].every(Number.isInteger);

  it('rounds each edge to the nearest whole pixel', () => {
    expect(snapCropRect({ x: 287.4, y: 177.3, width: 1439.2, height: 1082.6 }, image)).toEqual({
      x: 287,
      y: 177,
      width: 1440,
      height: 1083,
    });
  });

  it('keeps at least one pixel and stays inside the image', () => {
    expect(snapCropRect({ x: 2879.8, y: -3, width: 0.1, height: 0.2 }, image)).toEqual({
      x: 2879,
      y: 0,
      width: 1,
      height: 1,
    });
    expect(snapCropRect({ x: 2000, y: 1000, width: 5000, height: 5000 }, image)).toEqual({
      x: 2000,
      y: 1000,
      width: 880,
      height: 800,
    });
  });

  it('gives whole pixels from fractional drags, moves, resizes and reflows', () => {
    expect(isWhole(createCropRectFromPoints(287.4, 177.3, 1726.9, 1259.8, null, image))).toBe(true);
    expect(isWhole(createCropRectFromPoints(287.4, 177.3, 1726.9, 1259.8, 16 / 9, image))).toBe(
      true
    );
    const drawn = createCropRectFromPoints(287.4, 177.3, 1726.9, 1259.8, null, image);
    const moved = moveCropRect(drawn, 10.6, -3.3, image);
    expect(isWhole(moved)).toBe(true);
    expect(moved).toMatchObject({ width: drawn.width, height: drawn.height });
    expect(isWhole(resizeCropRect(drawn, 'nw', 100.7, 90.2, null, image))).toBe(true);
    expect(isWhole(reflowCropRectToAspect(drawn, 16 / 9, image))).toBe(true);
  });

  it('rebases shapes by the same integer offset', () => {
    const rect = createCropRectFromPoints(287.4, 177.3, 1726.9, 1259.8, null, image);
    const [shape] = cropAndRebaseShapes(
      [{ id: 'r', type: 'rect', x: 500, y: 400, width: 100, height: 50 } as AnnotationShape],
      rect
    );
    expect(shape).toMatchObject({ x: 500 - rect.x, y: 400 - rect.y, width: 100, height: 50 });
    expect(Number.isInteger((shape as { x: number }).x)).toBe(true);
  });
});

describe('translateShape', () => {
  it('moves control points with point-based shapes', () => {
    const out = translateShape(
      { id: 'a', points: [0, 0, 10, 10], controlPoint: { x: 5, y: 5 } },
      3,
      -2
    );
    expect(out).toMatchObject({ points: [3, -2, 13, 8], controlPoint: { x: 8, y: 3 } });
  });

  it('treats a shape with an empty points array as positioned', () => {
    expect(translateShape({ id: 'a', points: [], x: 1, y: 2 }, 5, 5)).toMatchObject({ x: 6, y: 7 });
  });

  it('defaults a missing origin to zero and does not mutate', () => {
    const shape = { id: 'a' };
    expect(translateShape(shape, 4, 6)).toMatchObject({ x: 4, y: 6 });
    expect(shape).toEqual({ id: 'a' });
  });
});

describe('spotlight geometry', () => {
  const shape = { x: 10, y: 20, width: 100, height: 50, cornerRadius: undefined } as never;

  it('scales the hole to screen space with the default 20% corner radius', () => {
    expect(getSpotlightHole(shape, 2)).toEqual({
      x: 20,
      y: 40,
      width: 200,
      height: 100,
      radius: 10,
    });
  });

  it('never returns a hole smaller than 1px or a negative radius', () => {
    const hole = getSpotlightHole(
      { x: 0, y: 0, width: 0, height: 0, cornerRadius: -50 } as never,
      1
    );
    expect(hole.width).toBe(1);
    expect(hole.height).toBe(1);
    expect(hole.radius).toBe(0);
  });

  it('honours an explicit 0 radius (not the default)', () => {
    expect(getSpotlightHole({ ...(shape as object), cornerRadius: 0 } as never, 1).radius).toBe(0);
  });

  it('traceRoundedRect caps the radius at half the shorter side', () => {
    const calls: Array<[string, ...number[]]> = [];
    const ctx = new Proxy(
      {},
      {
        get:
          (_t, name: string) =>
          (...args: number[]) =>
            calls.push([name, ...args]),
      }
    ) as never;
    traceRoundedRect(ctx, 0, 0, 100, 20, 999);
    expect(calls[0]).toEqual(['moveTo', 10, 0]);
    expect(calls.at(-1)![0]).toBe('closePath');
  });
});

describe('editor view state', () => {
  const rect = { id: 'r', type: 'rect' } as unknown as AnnotationShape;

  it('edits the next step number with the step tool, or the selected step', () => {
    const callout = { id: 'c', type: 'callout', number: 4 } as unknown as AnnotationShape;
    expect(getStepNumberTarget('callout', undefined)).toEqual({ kind: 'next' });
    expect(getStepNumberTarget('select', callout)).toEqual({ kind: 'selected', number: 4 });
    expect(getStepNumberTarget('select', rect)).toBeNull();
    expect(getStepNumberTarget('rect', undefined)).toBeNull();
  });

  it('prioritises sampling, then panning, then an explicit cursor, then the tool', () => {
    const base = { isSampling: false, isPanning: false, isPanDragging: false, cursor: 'default' };
    expect(
      getStageCursor({ ...base, isSampling: true, isPanning: true, effectiveTool: 'select' })
    ).toBe('crosshair');
    expect(getStageCursor({ ...base, isPanning: true, effectiveTool: 'select' })).toBe('grab');
    expect(
      getStageCursor({ ...base, isPanning: true, isPanDragging: true, effectiveTool: 'select' })
    ).toBe('grabbing');
    expect(getStageCursor({ ...base, cursor: 'move', effectiveTool: 'rect' })).toBe('move');
    expect(getStageCursor({ ...base, effectiveTool: 'select' })).toBe('default');
    expect(getStageCursor({ ...base, effectiveTool: 'pen' })).toBe('crosshair');
  });

  it('computes minimap geometry, clamping the viewport box into the minimap', () => {
    const { minimapWidth, minimapHeight, minimapViewportBox } = getMinimapGeometry(1800, 900, {
      scrollLeft: -50,
      scrollTop: 360,
      width: 5000,
      height: 300,
    });
    expect(minimapWidth).toBe(180); // scale 0.1
    expect(minimapHeight).toBe(90);
    expect(minimapViewportBox).toEqual({ x: 0, y: 36, width: 180, height: 30 });
  });

  it('keeps a tall capture inside the minimap height and accounts for the stage offset', () => {
    const { minimapScale, minimapWidth, minimapHeight, minimapViewportBox } = getMinimapGeometry(
      1000,
      9000,
      { scrollLeft: 16, scrollTop: 916, width: 1000, height: 900 },
      {
        x: 16,
        y: 16,
      }
    );
    expect(minimapScale).toBeCloseTo(0.02);
    expect(minimapHeight).toBeCloseTo(180);
    expect(minimapWidth).toBeCloseTo(20);
    expect(minimapViewportBox.y).toBeCloseTo(18);
    expect(minimapViewportBox.height).toBeCloseTo(18);
  });

  it('centres the view on a clicked minimap point', () => {
    expect(
      getScrollForMinimapPoint(
        { x: 10, y: 90 },
        0.02,
        { width: 800, height: 600 },
        { x: 16, y: 16 }
      )
    ).toEqual({ left: 116, top: 4216 });
  });

  it('does not divide by zero for an empty stage', () => {
    const { minimapHeight } = getMinimapGeometry(0, 100, {
      scrollLeft: 0,
      scrollTop: 0,
      width: 1,
      height: 1,
    });
    expect(Number.isFinite(minimapHeight)).toBe(true);
  });
});

describe('color sampling bounds', () => {
  it('centers the neighborhood on the point', () => {
    expect(getSampleBounds(10, 10, 100, 100, 5)).toEqual({ minX: 8, minY: 8, width: 5, height: 5 });
  });

  it('shrinks the neighborhood at image corners instead of leaving the image', () => {
    expect(getSampleBounds(0, 0, 100, 100, 5)).toEqual({ minX: 0, minY: 0, width: 3, height: 3 });
    expect(getSampleBounds(99, 99, 100, 100, 5)).toEqual({
      minX: 97,
      minY: 97,
      width: 3,
      height: 3,
    });
  });

  it('samples a single pixel for size 1', () => {
    expect(getSampleBounds(5, 5, 10, 10, 1)).toEqual({ minX: 5, minY: 5, width: 1, height: 1 });
  });
});

describe('image keyframes', () => {
  const frame = (historyIndex: number, w: number, h: number, isCrop = true): ImageKeyframe => ({
    historyIndex,
    isCrop,
    snapshot: {
      objectUrl: `blob:o${historyIndex}`,
      previewUrl: `blob:p${historyIndex}`,
      imageSize: { width: w, height: h },
      revokeUrls: true,
    },
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps at most three crop snapshots, dropping the oldest first', () => {
    const frames = [
      frame(0, 10, 10, false),
      frame(1, 10, 10),
      frame(2, 10, 10),
      frame(3, 10, 10),
      frame(4, 10, 10),
    ];
    const kept = trimCropKeyframes(frames)
      .filter((f) => f.isCrop)
      .map((f) => f.historyIndex);
    expect(kept).toEqual([2, 3, 4]);
  });

  it('never drops the original (non-crop) frame', () => {
    const frames = [frame(0, 10, 10, false), ...[1, 2, 3, 4, 5].map((i) => frame(i, 10, 10))];
    expect(trimCropKeyframes(frames)[0].isCrop).toBe(false);
  });

  it('drops oldest crops until under the pixel budget', () => {
    const frames = [frame(1, 5000, 5000), frame(2, 5000, 5000)]; // 25 MP each, budget 40 MP
    expect(trimCropKeyframes(frames).map((f) => f.historyIndex)).toEqual([2]);
  });

  it('returns the same array when nothing needs trimming', () => {
    const frames = [frame(1, 10, 10)];
    expect(trimCropKeyframes(frames)).toBe(frames);
  });

  it('revokes URLs only for snapshots that are no longer referenced', () => {
    const revoke = vi.fn();
    vi.stubGlobal('URL', { revokeObjectURL: revoke });
    const kept = frame(1, 10, 10);
    const dropped = frame(2, 10, 10);
    disposeRemovedKeyframes([kept, dropped], [kept]);
    expect(revoke.mock.calls.map((c) => c[0]).sort()).toEqual(['blob:o2', 'blob:p2']);
  });

  it('does not revoke URLs a snapshot does not own', () => {
    const revoke = vi.fn();
    vi.stubGlobal('URL', { revokeObjectURL: revoke });
    const owned: ImageSnapshot = {
      objectUrl: 'blob:x',
      previewUrl: null,
      imageSize: { width: 1, height: 1 },
      revokeUrls: false,
    };
    disposeRemovedKeyframes([{ historyIndex: 0, isCrop: false, snapshot: owned }], []);
    expect(revoke).not.toHaveBeenCalled();
  });
});
