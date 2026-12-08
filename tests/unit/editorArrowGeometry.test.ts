import { describe, expect, it } from 'vitest';
import {
  TAPERED_ARROW,
  approximateBezierLength,
  buildTaperedArrowOutline,
  getBezierTangentAngle,
  getSketchedHeadSize,
  getTaperedHeadLength,
  type TaperedArrowInput,
} from '@/pages/editor/utils/arrowMath';

const straight = (length: number, strokeWidth: number): TaperedArrowInput => ({
  x1: 0,
  y1: 0,
  cpX: length / 2,
  cpY: 0,
  x2: length,
  y2: 0,
  strokeWidth,
});

const pairs = (flat: number[]) => {
  const result: Array<[number, number]> = [];
  for (let i = 0; i < flat.length; i += 2) result.push([flat[i], flat[i + 1]]);
  return result;
};

describe('buildTaperedArrowOutline', () => {
  it('scales the head with the stroke width, well under the old 18px floor for thin arrows', () => {
    const thin = buildTaperedArrowOutline(straight(400, 4));
    const thick = buildTaperedArrowOutline(straight(400, 8));
    expect(thin.headLength).toBeCloseTo(4 * TAPERED_ARROW.headLengthRatio);
    expect(thin.headLength).toBeLessThan(18);
    expect(thick.headLength / thin.headLength).toBeCloseTo(2);
    expect(thick.headHalfWidth / thin.headHalfWidth).toBeCloseTo(2);
  });

  it('caps the head on short arrows so the shaft survives and never passes the tip', () => {
    for (const length of [4, 10, 25, 40, 80]) {
      for (const strokeWidth of [2, 6, 12, 24]) {
        const arrow = buildTaperedArrowOutline(straight(length, strokeWidth));
        expect(arrow.headLength).toBeLessThanOrEqual(length * TAPERED_ARROW.maxHeadFraction + 1e-6);
        expect(arrow.shaftEnd.x).toBeGreaterThan(0);
        expect(arrow.shaftEnd.x).toBeLessThan(length);
        // The shaft stays narrower than the head, so even a stubby arrow reads as an arrow.
        expect(arrow.shaftWidth / 2).toBeLessThan(arrow.headHalfWidth);
      }
    }
  });

  it('gives a short arrow a visibly smaller head than a long one, growing with the length', () => {
    const w = 4;
    const full = w * TAPERED_ARROW.headLengthRatio;
    const long = buildTaperedArrowOutline(straight(400, w)).headLength;
    const short = buildTaperedArrowOutline(straight(40, w)).headLength;
    expect(long).toBeCloseTo(full);
    expect(short).toBeLessThan(full * 0.7);
    // Never below the readable minimum, and monotonic in the length.
    expect(short).toBeGreaterThanOrEqual(w * TAPERED_ARROW.minHeadRatio - 1e-9);
    let previous = 0;
    for (let length = 20; length <= 200; length += 5) {
      const head = getTaperedHeadLength(w, length);
      expect(head).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(head).toBeLessThanOrEqual(full + 1e-9);
      previous = head;
    }
    // Full size from headLengthRatio / headGrowth stroke widths on.
    expect(
      getTaperedHeadLength(w, (w * TAPERED_ARROW.headLengthRatio) / TAPERED_ARROW.headGrowth)
    ).toBeCloseTo(full);
  });

  it('scales a sketched head down on short arrows too', () => {
    expect(getSketchedHeadSize(18, 4, 400)).toBe(18);
    expect(getSketchedHeadSize(18, 4, 40)).toBeLessThan(12);
    expect(getSketchedHeadSize(18, 4, 40)).toBeGreaterThanOrEqual(4 * 2.2 - 1e-9);
    expect(getSketchedHeadSize(18, 4, 6)).toBeLessThanOrEqual(3);
    expect(getSketchedHeadSize(18, 20, 400)).toBe(44);
  });

  it('measures the arrow length the sketched head grows with, curve included', () => {
    expect(approximateBezierLength(0, 0, 50, 0, 100, 0)).toBeCloseTo(100, 6);
    // A bent arrow is longer than its chord.
    expect(approximateBezierLength(0, 0, 50, 60, 100, 0)).toBeGreaterThan(100);
  });

  it('returns a finite closed polygon whose tip is exactly the end point', () => {
    const input = { x1: 12, y1: 30, cpX: 140, cpY: -40, x2: 260, y2: 90, strokeWidth: 6 };
    const { outline } = buildTaperedArrowOutline(input);
    expect(outline.length % 2).toBe(0);
    expect(outline.length).toBeGreaterThanOrEqual(6);
    expect(outline.every(Number.isFinite)).toBe(true);
    expect(pairs(outline).some(([x, y]) => x === input.x2 && y === input.y2)).toBe(true);
  });

  it('is symmetric about the axis of a straight horizontal arrow', () => {
    const { outline } = buildTaperedArrowOutline(straight(300, 6));
    const points = pairs(outline);
    for (const [x, y] of points) {
      const mirror = points.some(([mx, my]) => Math.abs(mx - x) < 1e-6 && Math.abs(my + y) < 1e-6);
      expect(mirror).toBe(true);
    }
  });

  it('tapers: narrower at the tail than where the shaft meets the head', () => {
    const arrow = buildTaperedArrowOutline(straight(300, 8));
    expect(arrow.tailWidth).toBeLessThan(arrow.shaftWidth);
    expect(arrow.shaftWidth).toBeCloseTo(8);

    const halfWidthAt = (x: number) =>
      Math.max(
        ...pairs(arrow.outline)
          .filter(([px]) => Math.abs(px - x) < 12)
          .map(([, py]) => Math.abs(py))
      );
    expect(halfWidthAt(20)).toBeLessThan(halfWidthAt(arrow.shaftEnd.x - 20));
  });

  it('points a curved arrow head along the curve tangent at the tip', () => {
    const input = { x1: 0, y1: 200, cpX: 150, cpY: 0, x2: 300, y2: 180, strokeWidth: 5 };
    const arrow = buildTaperedArrowOutline(input);
    const expected = getBezierTangentAngle(
      1,
      input.x1,
      input.y1,
      input.cpX,
      input.cpY,
      input.x2,
      input.y2
    );
    const actual = Math.atan2(input.y2 - arrow.shaftEnd.y, input.x2 - arrow.shaftEnd.x);
    expect(actual).toBeCloseTo(expected, 9);
    // The head base is centred on the shaft end, square to the head's axis.
    expect((arrow.headBaseLeft.x + arrow.headBaseRight.x) / 2).toBeCloseTo(arrow.shaftEnd.x, 9);
    expect((arrow.headBaseLeft.y + arrow.headBaseRight.y) / 2).toBeCloseTo(arrow.shaftEnd.y, 9);
  });

  it('handles zero-length and non-finite arrows without throwing', () => {
    const zero = buildTaperedArrowOutline({
      x1: 50,
      y1: 50,
      cpX: 50,
      cpY: 50,
      x2: 50,
      y2: 50,
      strokeWidth: 4,
    });
    expect(zero.outline).toEqual([]);
    expect(zero.headLength).toBe(0);

    const broken = buildTaperedArrowOutline({ ...straight(100, 4), x2: Number.NaN });
    expect(broken.outline).toEqual([]);
    expect(Number.isFinite(broken.shaftEnd.x)).toBe(true);

    const noStroke = buildTaperedArrowOutline(straight(100, 0));
    expect(noStroke.outline.every(Number.isFinite)).toBe(true);
  });

  it('keeps a valid head when the control point sits on the tip', () => {
    const arrow = buildTaperedArrowOutline({
      x1: 0,
      y1: 0,
      cpX: 100,
      cpY: 0,
      x2: 100,
      y2: 0,
      strokeWidth: 4,
    });
    expect(arrow.outline.every(Number.isFinite)).toBe(true);
    expect(arrow.shaftEnd.y).toBeCloseTo(0);
    expect(arrow.shaftEnd.x).toBeLessThan(100);
  });
});
