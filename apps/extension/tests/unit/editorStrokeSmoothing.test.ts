import { describe, expect, it } from 'vitest';
import { simplifyStroke, smoothStroke, straightenTail } from '@/pages/editor/utils/strokeSmoothing';

/** Deterministic pseudo-random numbers in [0, 1). */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/** Sum of absolute turning angles along a polyline. */
const totalTurning = (points: number[]) => {
  let total = 0;
  for (let i = 2; i + 3 < points.length; i += 2) {
    const a = Math.atan2(points[i + 1] - points[i - 1], points[i] - points[i - 2]);
    const b = Math.atan2(points[i + 3] - points[i + 1], points[i + 2] - points[i]);
    let turn = b - a;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    total += Math.abs(turn);
  }
  return total;
};

const jitteryLine = (count: number, amplitude: number) => {
  const random = seeded(7);
  const points: number[] = [];
  for (let i = 0; i < count; i++) points.push(i, (random() * 2 - 1) * amplitude);
  return points;
};

describe('simplifyStroke', () => {
  it('collapses a jittery horizontal line to a few points within epsilon of it', () => {
    const points = jitteryLine(200, 0.6);
    const simplified = simplifyStroke(points, 1);
    expect(simplified.length / 2).toBeLessThanOrEqual(4);
    for (let i = 1; i < simplified.length; i += 2) expect(Math.abs(simplified[i])).toBeLessThan(1);
  });

  it('keeps the first and last points', () => {
    const points = jitteryLine(50, 3);
    const simplified = simplifyStroke(points, 2);
    expect(simplified.slice(0, 2)).toEqual(points.slice(0, 2));
    expect(simplified.slice(-2)).toEqual(points.slice(-2));
  });

  it('reduces a perfectly straight multi-point line to its two end points', () => {
    const points: number[] = [];
    for (let i = 0; i <= 20; i++) points.push(i * 3, i * 2);
    expect(simplifyStroke(points, 0.5)).toEqual([0, 0, 60, 40]);
  });
});

describe('smoothStroke', () => {
  it('returns strokes shorter than three points unchanged, as a copy', () => {
    const single = [4, 5];
    const pair = [0, 0, 10, 10];
    expect(smoothStroke(single, { epsilon: 1 })).toEqual(single);
    expect(smoothStroke(pair, { epsilon: 1 })).toEqual(pair);
    expect(smoothStroke(pair, { epsilon: 1 })).not.toBe(pair);
  });

  it('keeps a straight line exactly straight with its two end points', () => {
    const points: number[] = [];
    for (let i = 0; i <= 40; i++) points.push(10 + i * 5, 20);
    expect(smoothStroke(points, { epsilon: 1 })).toEqual([10, 20, 210, 20]);
  });

  it('stays within epsilon of a jittery horizontal line and keeps the exact ends', () => {
    const points = jitteryLine(300, 0.8);
    const smoothed = smoothStroke(points, { epsilon: 1 });
    expect(smoothed.slice(0, 2)).toEqual(points.slice(0, 2));
    expect(smoothed.slice(-2)).toEqual(points.slice(-2));
    for (let i = 1; i < smoothed.length; i += 2) expect(Math.abs(smoothed[i])).toBeLessThan(1);
  });

  it('reduces zig-zag noise on a curve', () => {
    const random = seeded(42);
    const points: number[] = [];
    for (let i = 0; i < 400; i++) {
      const angle = (i / 400) * Math.PI;
      points.push(
        200 + Math.cos(angle) * 150 + (random() - 0.5) * 2,
        200 + Math.sin(angle) * 150 + (random() - 0.5) * 2
      );
    }
    const smoothed = smoothStroke(points, { epsilon: 1.5 });
    expect(totalTurning(smoothed)).toBeLessThan(totalTurning(points) / 20);
    // The overall half-circle shape is kept: total turning stays near pi.
    expect(totalTurning(smoothed)).toBeGreaterThan(Math.PI * 0.8);
    expect(totalTurning(smoothed)).toBeLessThan(Math.PI * 1.3);
  });

  it('leaves the corners of a sparsely sampled stroke in place', () => {
    // A fast zig-zag: points far apart are deliberate, not jitter.
    const zigzag = [0, 0, 40, 40, 80, 0, 120, 40, 160, 0];
    const smoothed = smoothStroke(zigzag, { epsilon: 1, iterations: 0 });
    expect(smoothed).toEqual(zigzag);
  });

  it('never produces NaN', () => {
    const smoothed = smoothStroke([0, 0, 0, 0, 0, 0, 5, 5, 5, 5], { epsilon: 1, iterations: 3 });
    expect(smoothed.every(Number.isFinite)).toBe(true);
    expect(smoothStroke(jitteryLine(30, 5), { epsilon: 0 }).every(Number.isFinite)).toBe(true);
  });

  it('runs a 10k-point stroke quickly without overflowing the stack', () => {
    const random = seeded(3);
    const walk: number[] = [0, 0];
    for (let i = 1; i < 10_000; i++) {
      walk.push(walk[walk.length - 2] + random() * 2 - 0.5, walk[walk.length - 1] + random() - 0.5);
    }
    // Points on a convex arc, so every split keeps one point: the deep-recursion worst case.
    const arc: number[] = [];
    for (let i = 0; i < 10_000; i++) {
      const angle = (i / 10_000) * Math.PI;
      arc.push(Math.cos(angle) * 5000, Math.sin(angle) * 5000);
    }

    const started = performance.now();
    const smoothedWalk = smoothStroke(walk, { epsilon: 1 });
    const simplifiedArc = simplifyStroke(arc, 0);
    const elapsed = performance.now() - started;

    expect(smoothedWalk.every(Number.isFinite)).toBe(true);
    expect(simplifiedArc.length).toBe(arc.length);
    expect(elapsed).toBeLessThan(1000);
  });
});

describe('straightenTail', () => {
  const points = [0, 0, 5, 1, 10, 3, 15, 2, 20, 4];

  it('keeps points up to the anchor, inclusive, then one straight segment to the end', () => {
    expect(straightenTail(points, 2, { x: 40, y: 40 })).toEqual([0, 0, 5, 1, 10, 3, 40, 40]);
  });

  it('clamps the anchor to the stroke', () => {
    expect(straightenTail(points, 99, { x: 1, y: 1 })).toEqual([...points, 1, 1]);
    expect(straightenTail(points, -3, { x: 1, y: 1 })).toEqual([0, 0, 1, 1]);
    expect(straightenTail([], 0, { x: 1, y: 1 })).toEqual([1, 1]);
  });

  it('does not mutate its input', () => {
    const copy = points.slice();
    straightenTail(points, 1, { x: 9, y: 9 });
    expect(points).toEqual(copy);
  });
});
