// Pen stroke clean-up: denoise, Ramer–Douglas–Peucker simplification, Chaikin smoothing, Shift lines.
// All functions are pure and work on flat [x, y, x, y, ...] lists in any one unit (image px).

/** Distance from (px, py) to the segment (ax, ay)–(bx, by). */
const distanceToSegment = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/**
 * Ramer–Douglas–Peucker simplification. Drops points that lie within `epsilon` of the segment
 * between the points kept around them; the first and last points are always kept. Iterative,
 * so long strokes cannot overflow the call stack. A trailing odd value is ignored.
 */
export function simplifyStroke(points: number[], epsilon: number): number[] {
  const count = Math.floor(points.length / 2);
  if (count < 3) return points.slice(0, count * 2);
  const tolerance = Number.isFinite(epsilon) && epsilon > 0 ? epsilon : 0;

  const keep = new Uint8Array(count);
  keep[0] = 1;
  keep[count - 1] = 1;
  const stack: number[] = [0, count - 1];

  while (stack.length > 0) {
    const last = stack.pop() as number;
    const first = stack.pop() as number;
    const ax = points[first * 2];
    const ay = points[first * 2 + 1];
    const bx = points[last * 2];
    const by = points[last * 2 + 1];

    let farthest = -1;
    let farthestDistance = tolerance;
    for (let i = first + 1; i < last; i++) {
      const distance = distanceToSegment(points[i * 2], points[i * 2 + 1], ax, ay, bx, by);
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthest = i;
      }
    }

    if (farthest !== -1) {
      keep[farthest] = 1;
      stack.push(first, farthest, farthest, last);
    }
  }

  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    if (keep[i]) result.push(points[i * 2], points[i * 2 + 1]);
  }
  return result;
}

/** Options for {@link smoothStroke}. */
export interface SmoothStrokeOptions {
  /** Simplification tolerance, in the same unit as the points. */
  epsilon: number;
  /** Chaikin corner-cutting passes (default 2). */
  iterations?: number;
}

/** Neighbours closer than this many epsilons count as hand jitter and get averaged. */
const DENOISE_REACH = 4;
/** Binomial [1, 2, 1] / 4 passes applied before simplifying. */
const DENOISE_PASSES = 2;

/**
 * Light low-pass filter for densely sampled input: each interior point moves to
 * (prev + 2·point + next) / 4, but only where both neighbours lie within `reach`, so the corners
 * of a fast, sparsely sampled stroke are left alone. Without it RDP keeps clusters of noise
 * extremes, which Chaikin then turns into small hooks. The end points never move.
 */
const denoise = (points: number[], reach: number): number[] => {
  let current = points;
  for (let pass = 0; pass < DENOISE_PASSES; pass++) {
    const next = current.slice();
    for (let i = 2; i < current.length - 2; i += 2) {
      const px = current[i - 2];
      const py = current[i - 1];
      const x = current[i];
      const y = current[i + 1];
      const nx = current[i + 2];
      const ny = current[i + 3];
      if (Math.hypot(x - px, y - py) > reach || Math.hypot(nx - x, ny - y) > reach) continue;
      next[i] = (px + 2 * x + nx) / 4;
      next[i + 1] = (py + 2 * y + ny) / 4;
    }
    current = next;
  }
  return current;
};

/** One Chaikin pass over an open polyline, keeping its exact first and last points. */
const chaikinPass = (points: number[]): number[] => {
  const count = points.length / 2;
  const result: number[] = [points[0], points[1]];
  for (let i = 0; i < count - 1; i++) {
    const ax = points[i * 2];
    const ay = points[i * 2 + 1];
    const bx = points[i * 2 + 2];
    const by = points[i * 2 + 3];
    // Quarter points; the ones that would sit next to an end point are dropped, so the ends stay.
    if (i > 0) result.push(0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by);
    if (i < count - 2) result.push(0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by);
  }
  result.push(points[points.length - 2], points[points.length - 1]);
  return result;
};

/**
 * Clean up a freehand stroke: average out jitter between closely spaced samples, simplify with
 * RDP, then round what is left with Chaikin corner cutting. The exact first and last points are
 * kept. Strokes with fewer than
 * three points come back as a copy; a straight run of points collapses to its two end points and
 * stays straight. Chaikin rounds sharp corners slightly, which suits a pen.
 */
export function smoothStroke(points: number[], options: SmoothStrokeOptions): number[] {
  if (points.length < 6) return points.slice();
  const epsilon = Number.isFinite(options.epsilon) && options.epsilon > 0 ? options.epsilon : 0;
  const even = points.slice(0, Math.floor(points.length / 2) * 2);
  let result = simplifyStroke(denoise(even, epsilon * DENOISE_REACH), epsilon);
  if (result.length < 6) return result;

  const iterations = Math.max(0, Math.floor(options.iterations ?? 2));
  for (let pass = 0; pass < iterations; pass++) result = chaikinPass(result);
  return result;
}

/**
 * Straighten the end of a stroke while Shift is held: keep points 0..anchorIndex (a point index,
 * inclusive, clamped to the stroke) and draw one straight segment from there to `end`.
 */
export function straightenTail(
  points: number[],
  anchorIndex: number,
  end: { x: number; y: number }
): number[] {
  const count = Math.floor(points.length / 2);
  if (count === 0) return [end.x, end.y];
  const anchor = Math.max(0, Math.min(count - 1, Math.floor(anchorIndex)));
  const result = points.slice(0, (anchor + 1) * 2);
  result.push(end.x, end.y);
  return result;
}
