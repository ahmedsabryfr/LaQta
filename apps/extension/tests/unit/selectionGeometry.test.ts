import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HANDLE_POSITIONS,
  MIN_SELECTION_SIZE,
  resizeSelectionRect,
  type HandlePosition,
} from '@/content/selection/resizeSelectionRect';
import { calculateViewportGaps } from '@/content/selection/distanceGuides';
import {
  clamp,
  computeHudPosition,
  computeToolbarPosition,
  estimateLabelWidth,
  getHandleCursor,
  intersectsRect,
  roundRect,
  toViewport,
  toViewportRect,
} from '@/content/selection/edit-region/geometry';

const start = { x: 100, y: 100, width: 200, height: 100 };

const resize = (
  handlePosition: HandlePosition,
  deltaX: number,
  deltaY: number,
  extra: Record<string, unknown> = {}
) => resizeSelectionRect({ startRect: start, handlePosition, deltaX, deltaY, ...extra });

describe('resizeSelectionRect: plain edge and corner drags', () => {
  it('moves only the edges a handle controls', () => {
    expect(resize('e', 30, 99)).toEqual({ x: 100, y: 100, width: 230, height: 100 });
    expect(resize('w', -30, 99)).toEqual({ x: 70, y: 100, width: 230, height: 100 });
    expect(resize('s', 99, 30)).toEqual({ x: 100, y: 100, width: 200, height: 130 });
    expect(resize('n', 99, -30)).toEqual({ x: 100, y: 70, width: 200, height: 130 });
  });

  it('corner handles move two edges and keep the opposite corner fixed', () => {
    expect(resize('se', 10, 20)).toEqual({ x: 100, y: 100, width: 210, height: 120 });
    expect(resize('nw', -10, -20)).toEqual({ x: 90, y: 80, width: 210, height: 120 });
    expect(resize('ne', 10, -20)).toEqual({ x: 100, y: 80, width: 210, height: 120 });
    expect(resize('sw', -10, 20)).toEqual({ x: 90, y: 100, width: 210, height: 120 });
  });

  it('never shrinks below the minimum size, and keeps the opposite edge anchored', () => {
    const e = resize('e', -500, 0);
    expect(e.width).toBe(MIN_SELECTION_SIZE);
    expect(e.x).toBe(100);
    const w = resize('w', 500, 0);
    expect(w.width).toBe(MIN_SELECTION_SIZE);
    expect(w.x + w.width).toBe(300);
  });

  it('honours a custom minimum size', () => {
    expect(resize('e', -500, 0, { minSize: 50 }).width).toBe(50);
  });

  it('keeps the rect inside the document origin', () => {
    const r = resize('nw', -500, -500);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.x + r.width).toBe(300);
    expect(r.y + r.height).toBe(200);
  });

  it('a zero delta is the identity for every handle', () => {
    for (const h of HANDLE_POSITIONS) expect(resize(h, 0, 0)).toEqual(start);
  });

  it('always yields a rect at least the minimum size for any drag', () => {
    for (const h of HANDLE_POSITIONS) {
      for (const [dx, dy] of [
        [-9999, -9999],
        [9999, 9999],
        [-9999, 9999],
        [9999, -9999],
      ]) {
        for (const opts of [{}, { preserveAspectRatio: true }, { resizeFromCenter: true }]) {
          const r = resize(h, dx, dy, opts);
          expect(r.width, `${h} ${dx},${dy} ${JSON.stringify(opts)}`).toBeGreaterThanOrEqual(
            MIN_SELECTION_SIZE
          );
          expect(r.height).toBeGreaterThanOrEqual(MIN_SELECTION_SIZE);
          expect(r.x).toBeGreaterThanOrEqual(0);
          expect(r.y).toBeGreaterThanOrEqual(0);
          for (const v of Object.values(r)) expect(Number.isFinite(v)).toBe(true);
        }
      }
    }
  });
});

describe('resizeSelectionRect: resize from center', () => {
  it('grows symmetrically around the center', () => {
    const r = resize('e', 20, 0, { resizeFromCenter: true });
    expect(r).toEqual({ x: 80, y: 100, width: 240, height: 100 });
  });

  it('a west drag outward grows both sides', () => {
    const r = resize('w', -20, 0, { resizeFromCenter: true });
    expect(r).toEqual({ x: 80, y: 100, width: 240, height: 100 });
  });

  it('edge handles leave the other axis untouched', () => {
    const r = resize('s', 50, 10, { resizeFromCenter: true });
    expect(r.x).toBe(100);
    expect(r.width).toBe(200);
    expect(r.height).toBe(120);
    expect(r.y).toBe(90);
  });
});

describe('resizeSelectionRect: preserve aspect ratio', () => {
  const ratio = start.width / start.height;

  it('keeps the ratio when dragging a corner', () => {
    for (const h of ['nw', 'ne', 'se', 'sw'] as const) {
      const r = resize(h, 40, 10, { preserveAspectRatio: true });
      expect(r.width / r.height).toBeCloseTo(ratio, 5);
    }
  });

  it('anchors the opposite corner', () => {
    const se = resize('se', 40, 10, { preserveAspectRatio: true });
    expect([se.x, se.y]).toEqual([100, 100]);
    const nw = resize('nw', -40, -10, { preserveAspectRatio: true });
    expect([nw.x + nw.width, nw.y + nw.height]).toEqual([300, 200]);
  });

  it('is ignored for edge handles', () => {
    expect(resize('e', 30, 0, { preserveAspectRatio: true })).toEqual(resize('e', 30, 0));
  });

  it('combines with resize-from-center around the same center', () => {
    const r = resize('se', 40, 10, { preserveAspectRatio: true, resizeFromCenter: true });
    expect(r.x + r.width / 2).toBeCloseTo(200, 5);
    expect(r.y + r.height / 2).toBeCloseTo(150, 5);
    expect(r.width / r.height).toBeCloseTo(ratio, 5);
  });

  it('shrinks to the minimum while preserving the ratio', () => {
    const r = resize('se', -9999, -9999, { preserveAspectRatio: true });
    expect(r.width).toBeGreaterThanOrEqual(MIN_SELECTION_SIZE);
    expect(r.height).toBeGreaterThanOrEqual(MIN_SELECTION_SIZE);
    expect(r.width / r.height).toBeCloseTo(ratio, 3);
  });
});

describe('calculateViewportGaps', () => {
  const viewport = { left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 };
  const rect = (l: number, t: number, w: number, h: number) => ({
    left: l,
    top: t,
    right: l + w,
    bottom: t + h,
    width: w,
    height: h,
  });

  it('reports a guide per side with distance and midpoint label', () => {
    const guides = calculateViewportGaps(rect(100, 50, 300, 200), viewport);
    const bySide = Object.fromEntries(guides.map((g) => [g.side, g]));
    expect(Object.keys(bySide).sort()).toEqual(['bottom', 'left', 'right', 'top']);
    expect(bySide.top.distance).toBe(50);
    expect(bySide.left.distance).toBe(100);
    expect(bySide.right.distance).toBe(600);
    expect(bySide.bottom.distance).toBe(550);
    expect(bySide.top.labelPoint).toEqual({ x: 250, y: 25 });
    expect(bySide.top.orientation).toBe('vertical');
    expect(bySide.left.orientation).toBe('horizontal');
  });

  it('omits sides whose gap is below the minimum, including selections touching the edge', () => {
    const guides = calculateViewportGaps(rect(0, 5, 995, 400), viewport, 10);
    expect(guides.map((g) => g.side).sort()).toEqual(['bottom']);
  });

  it('omits negative gaps when the selection extends past the viewport', () => {
    const guides = calculateViewportGaps(rect(-20, -20, 2000, 2000), viewport);
    expect(guides).toEqual([]);
  });

  it('rounds the displayed distance', () => {
    const [guide] = calculateViewportGaps(rect(100.4, 100.6, 100, 100), viewport).filter(
      (g) => g.side === 'left'
    );
    expect(guide.distance).toBe(100);
  });
});

describe('region editor geometry helpers', () => {
  afterEach(() => vi.unstubAllGlobals());
  const win = (innerWidth = 1000, innerHeight = 800, scrollX = 0, scrollY = 0) =>
    vi.stubGlobal('window', { innerWidth, innerHeight, scrollX, scrollY });

  it('clamp and roundRect', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(roundRect({ x: 1.4, y: 1.5, width: 2.6, height: 3.49 })).toEqual({
      x: 1,
      y: 2,
      width: 3,
      height: 3,
    });
  });

  it('maps handles to the right resize cursors', () => {
    expect(getHandleCursor('n')).toBe('ns-resize');
    expect(getHandleCursor('s')).toBe('ns-resize');
    expect(getHandleCursor('e')).toBe('ew-resize');
    expect(getHandleCursor('w')).toBe('ew-resize');
    expect(getHandleCursor('ne')).toBe('nesw-resize');
    expect(getHandleCursor('sw')).toBe('nesw-resize');
    expect(getHandleCursor('nw')).toBe('nwse-resize');
    expect(getHandleCursor('se')).toBe('nwse-resize');
  });

  it('converts document coordinates to viewport coordinates using the scroll offset', () => {
    win(1000, 800, 20, 300);
    expect(toViewport({ x: 120.4, y: 700, width: 50.4, height: 60.6 })).toEqual({
      left: 100,
      top: 400,
      width: 50,
      height: 61,
    });
    expect(toViewportRect({ x: 120, y: 700, width: 50, height: 60 })).toEqual({
      left: 100,
      top: 400,
      right: 150,
      bottom: 460,
      width: 50,
      height: 60,
    });
  });

  it('intersectsRect is false for edge-touching boxes', () => {
    const a = { left: 0, top: 0, width: 10, height: 10 };
    expect(intersectsRect(a, { left: 5, top: 5, width: 10, height: 10 })).toBe(true);
    expect(intersectsRect(a, { left: 10, top: 0, width: 10, height: 10 })).toBe(false);
    expect(intersectsRect(a, { left: 0, top: 10, width: 10, height: 10 })).toBe(false);
  });

  it('estimates label width with a floor', () => {
    expect(estimateLabelWidth('')).toBe(32);
    expect(estimateLabelWidth('1234px')).toBe(6 * 7 + 18);
  });

  describe('HUD placement', () => {
    it('sits above the selection when there is room', () => {
      win();
      expect(computeHudPosition({ left: 200, top: 300, width: 100, height: 100 }, 80, 24)).toEqual({
        left: 200,
        top: 300 - 24 - 12,
      });
    });

    it('flips below when the top would clip', () => {
      win();
      expect(computeHudPosition({ left: 200, top: 20, width: 100, height: 100 }, 80, 24).top).toBe(
        20 + 100 + 12
      );
    });

    it('stays inside the viewport for a full-height selection and a right-edge selection', () => {
      win();
      const pos = computeHudPosition({ left: 990, top: 0, width: 10, height: 800 }, 80, 24);
      expect(pos.left).toBeLessThanOrEqual(1000 - 80 - 12);
      expect(pos.top).toBeGreaterThanOrEqual(12);
      expect(pos.top + 24).toBeLessThanOrEqual(800 - 12);
    });
  });

  describe('toolbar placement', () => {
    it('is centered below the selection', () => {
      win();
      expect(
        computeToolbarPosition({ left: 200, top: 100, width: 200, height: 100 }, 100, 40)
      ).toEqual({ left: 250, top: 216 });
    });

    it('flips above when it would overflow the bottom', () => {
      win();
      const pos = computeToolbarPosition({ left: 200, top: 600, width: 200, height: 150 }, 100, 40);
      expect(pos.top).toBe(600 - 40 - 16);
    });

    it('moves inside the selection when neither side fits (full-viewport selection)', () => {
      win();
      const pos = computeToolbarPosition({ left: 0, top: 0, width: 1000, height: 800 }, 300, 40);
      expect(pos.top).toBeGreaterThanOrEqual(12);
      expect(pos.top + 40).toBeLessThanOrEqual(800 - 12);
    });

    it('clamps horizontally for edge selections', () => {
      win();
      expect(
        computeToolbarPosition({ left: 0, top: 100, width: 20, height: 20 }, 300, 40).left
      ).toBe(12);
      expect(
        computeToolbarPosition({ left: 980, top: 100, width: 20, height: 20 }, 300, 40).left
      ).toBe(1000 - 300 - 12);
    });
  });
});
