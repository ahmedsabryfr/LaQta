// Arrow math utilities for bezier curves and arrowhead calculations

/**
 * Calculate points along a quadratic bezier curve
 */
export function calculateBezierPoints(
  x1: number,
  y1: number,
  cpX: number,
  cpY: number,
  x2: number,
  y2: number,
  segments: number = 20,
  tMax: number = 1
): number[] {
  const points: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * tMax;
    const mt = 1 - t;

    // Quadratic bezier formula: B(t) = (1-t)²P0 + 2(1-t)tP1 + t²P2
    const x = mt * mt * x1 + 2 * mt * t * cpX + t * t * x2;
    const y = mt * mt * y1 + 2 * mt * t * cpY + t * t * y2;

    points.push(x, y);
  }

  return points;
}

/**
 * Calculate the angle at the end of a path (for arrowhead direction)
 * @param {number[]} points - Array of [x, y, x, y, ...] points
 * @returns {number} Angle in radians
 */
export function calculateArrowAngle(points: number[]) {
  if (points.length < 4) return 0;

  // Get the last two points
  const x1 = points[points.length - 4];
  const y1 = points[points.length - 3];
  const x2 = points[points.length - 2];
  const y2 = points[points.length - 1];

  return Math.atan2(y2 - y1, x2 - x1);
}

/**
 * Calculate arrowhead triangle points
 * @param {number} tipX - Arrow tip X position
 * @param {number} tipY - Arrow tip Y position
 * @param {number} angle - Angle of the arrow in radians
 * @param {number} size - Size of the arrowhead
 * @param {number} headAngle - Half-angle of the arrowhead in radians
 * @returns {number[]} Array of [x, y, x, y, x, y] for the triangle
 */
export function calculateArrowhead(
  tipX: number,
  tipY: number,
  angle: number,
  size: number,
  headAngle = Math.PI / 6
) {
  // Left point of arrowhead
  const leftX = tipX - size * Math.cos(angle - headAngle);
  const leftY = tipY - size * Math.sin(angle - headAngle);

  // Right point of arrowhead
  const rightX = tipX - size * Math.cos(angle + headAngle);
  const rightY = tipY - size * Math.sin(angle + headAngle);

  return [tipX, tipY, leftX, leftY, rightX, rightY];
}

/**
 * Calculate the default control point position (midpoint with offset)
 * @param {number} x1 - Start X
 * @param {number} y1 - Start Y
 * @param {number} x2 - End X
 * @param {number} y2 - End Y
 * @returns {{ x: number, y: number }} Control point position
 */
export function getDefaultControlPoint(x1: number, y1: number, x2: number, y2: number) {
  // Midpoint of the line
  return {
    x: (x1 + x2) / 2,
    y: (y1 + y2) / 2,
  };
}

/**
 * Calculate perpendicular offset for control point (creates a natural curve)
 * @param {number} x1 - Start X
 * @param {number} y1 - Start Y
 * @param {number} x2 - End X
 * @param {number} y2 - End Y
 * @param {number} offset - Perpendicular offset amount
 * @returns {{ x: number, y: number }} Control point position
 */
export function getPerpendicularControlPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  offset: number
) {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;

  // Calculate perpendicular direction
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);

  if (length === 0) return { x: midX, y: midY };

  // Perpendicular unit vector
  const perpX = -dy / length;
  const perpY = dx / length;

  return {
    x: midX + perpX * offset,
    y: midY + perpY * offset,
  };
}

/**
 * Check if a control point is close enough to the default position to be considered "straight"
 * @param {number} cpX - Control point X
 * @param {number} cpY - Control point Y
 * @param {number} x1 - Start X
 * @param {number} y1 - Start Y
 * @param {number} x2 - End X
 * @param {number} y2 - End Y
 * @param {number} threshold - Distance threshold
 * @returns {boolean} True if the arrow is effectively straight
 */
export function isArrowStraight(
  cpX: number,
  cpY: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  threshold = 5
) {
  const defaultCp = getDefaultControlPoint(x1, y1, x2, y2);
  const distance = Math.hypot(cpX - defaultCp.x, cpY - defaultCp.y);
  return distance < threshold;
}

/**
 * Get the tangent angle at a point on a quadratic bezier curve
 * @param {number} t - Parameter (0 to 1)
 * @param {number} x1 - Start X
 * @param {number} y1 - Start Y
 * @param {number} cpX - Control point X
 * @param {number} cpY - Control point Y
 * @param {number} x2 - End X
 * @param {number} y2 - End Y
 * @returns {number} Angle in radians
 */
export function getBezierTangentAngle(
  t: number,
  x1: number,
  y1: number,
  cpX: number,
  cpY: number,
  x2: number,
  y2: number
) {
  // Derivative of quadratic bezier: B'(t) = 2(1-t)(P1-P0) + 2t(P2-P1)
  const mt = 1 - t;
  const dx = 2 * mt * (cpX - x1) + 2 * t * (x2 - cpX);
  const dy = 2 * mt * (cpY - y1) + 2 * t * (y2 - cpY);

  return Math.atan2(dy, dx);
}

/**
 * Shorten a bezier curve to account for arrowhead
 * Returns new end point that's `offset` pixels before the actual end
 * @param {number} x1 - Start X
 * @param {number} y1 - Start Y
 * @param {number} cpX - Control point X
 * @param {number} cpY - Control point Y
 * @param {number} x2 - End X
 * @param {number} y2 - End Y
 * @param {number} offset - Distance to shorten
 * @returns {{ x: number, y: number, t: number }} New end point and t value
 */
export function shortenBezierEnd(
  x1: number,
  y1: number,
  cpX: number,
  cpY: number,
  x2: number,
  y2: number,
  offset: number
) {
  // Approximate by finding a t value that's `offset` pixels from the end
  // Use binary search for accuracy
  const totalLength = approximateBezierLength(x1, y1, cpX, cpY, x2, y2);
  const targetLength = Math.max(0, totalLength - offset);

  if (targetLength <= 0) {
    return { x: x1, y: y1, t: 0 };
  }

  // Binary search for the t value
  let low = 0;
  let high = 1;

  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    const lengthAtMid = approximateBezierLength(x1, y1, cpX, cpY, x2, y2, mid);

    if (lengthAtMid < targetLength) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const t = (low + high) / 2;
  const mt = 1 - t;

  return {
    x: mt * mt * x1 + 2 * mt * t * cpX + t * t * x2,
    y: mt * mt * y1 + 2 * mt * t * cpY + t * t * y2,
    t,
  };
}

/**
 * Approximate the length of a quadratic bezier curve
 * @param {number} x1 - Start X
 * @param {number} y1 - Start Y
 * @param {number} cpX - Control point X
 * @param {number} cpY - Control point Y
 * @param {number} x2 - End X
 * @param {number} y2 - End Y
 * @param {number} tMax - Maximum t value (default 1)
 * @returns {number} Approximate length
 */
export function approximateBezierLength(
  x1: number,
  y1: number,
  cpX: number,
  cpY: number,
  x2: number,
  y2: number,
  tMax = 1
) {
  const segments = 20;
  let length = 0;
  let prevX = x1;
  let prevY = y1;

  for (let i = 1; i <= segments; i++) {
    const t = (i / segments) * tMax;
    const mt = 1 - t;

    const x = mt * mt * x1 + 2 * mt * t * cpX + t * t * x2;
    const y = mt * mt * y1 + 2 * mt * t * cpY + t * t * y2;

    length += Math.hypot(x - prevX, y - prevY);
    prevX = x;
    prevY = y;
  }

  return length;
}

/**
 * Calculate sketched arrowhead points with organic styling
 * Creates a hand-drawn looking arrowhead with separate strokes
 * @param {number} tipX - Arrow tip X position
 * @param {number} tipY - Arrow tip Y position
 * @param {number} angle - Angle of the arrow in radians
 * @param {number} size - Size of the arrowhead
 * @returns {{ left: number[], right: number[] }} Two separate stroke paths for the arrowhead wings
 */
export function calculateSketchedArrowhead(
  tipX: number,
  tipY: number,
  angle: number,
  size: number
) {
  const headAngle = Math.PI / 5; // Slightly wider angle for sketched look
  const organicSize = size * 1.1; // Slightly larger for sketched style

  // Left wing with slight curve
  const leftAngle = angle - headAngle;
  const leftEndX = tipX - organicSize * Math.cos(leftAngle);
  const leftEndY = tipY - organicSize * Math.sin(leftAngle);

  // Right wing with slight curve
  const rightAngle = angle + headAngle;
  const rightEndX = tipX - organicSize * Math.cos(rightAngle);
  const rightEndY = tipY - organicSize * Math.sin(rightAngle);

  return {
    left: [tipX, tipY, leftEndX, leftEndY],
    right: [tipX, tipY, rightEndX, rightEndY],
  };
}

/**
 * Calculate how far the sketched arrowhead extends backward along the shaft direction.
 * This is used to shorten the shaft so it doesn't overlap the sketched head wings.
 * @param {number} size - Base arrowhead size
 * @returns {number} Backward extension distance
 */
export function getSketchedArrowheadBackoff(size: number): number {
  const headAngle = Math.PI / 5;
  const organicSize = size * 1.1;
  return organicSize * Math.cos(headAngle);
}

/**
 * Proportions of the filled, tapered ("straight" style) arrow, as multiples of the stroke width.
 * The head is long and wide enough to read at a glance next to a thick shaft, the shaft tapers
 * towards the tail so the arrow points even without its head, and short arrows give up head
 * length before they give up their shaft.
 */
export const TAPERED_ARROW = {
  /** Head length as a multiple of the stroke width, for arrows long enough to afford it. */
  headLengthRatio: 4.2,
  /** Half of the head's base width, as a fraction of the head length. */
  headHalfWidthRatio: 0.6,
  /** The head never takes more than this share of the arrow's length. */
  maxHeadFraction: 0.45,
  /**
   * Below full size the head grows with the arrow: this share of the arrow's length. A thin
   * arrow reaches its full head at headLengthRatio / headGrowth (21) stroke widths long.
   */
  headGrowth: 0.2,
  /** The smallest head, as a multiple of the stroke width, so a short arrow still reads. */
  minHeadRatio: 2.4,
  /** Shaft width at the tail, as a fraction of the shaft width at the head. */
  tailWidthRatio: 0.45,
  /** Centre-line samples along the shaft. */
  shaftSamples: 28,
  /** Segments in the rounded tail cap. */
  tailCapSegments: 8,
} as const;

/**
 * Head length for a tapered arrow: full size (headLengthRatio stroke widths) on long arrows,
 * growing with the length on short ones so a short arrow's head is visibly smaller than a long
 * arrow's, never below a readable minimum and never more than maxHeadFraction of the length.
 */
export function getTaperedHeadLength(strokeWidth: number, length: number): number {
  const full = strokeWidth * TAPERED_ARROW.headLengthRatio;
  const grown = Math.max(
    strokeWidth * TAPERED_ARROW.minHeadRatio,
    length * TAPERED_ARROW.headGrowth
  );
  return Math.min(full, grown, length * TAPERED_ARROW.maxHeadFraction);
}

/** Share of a sketched arrow's length its head grows with, below its full size. */
export const SKETCHED_HEAD_GROWTH = 0.25;

/**
 * Wing length for a sketched arrow: the shape's pointer size (never under 2.2 stroke widths) on
 * long arrows, scaling down with the length on short ones, and never more than half the length.
 */
export function getSketchedHeadSize(
  pointerSize: number,
  strokeWidth: number,
  length: number
): number {
  const full = Math.max(pointerSize, strokeWidth * 2.2);
  const grown = Math.max(strokeWidth * 2.2, length * SKETCHED_HEAD_GROWTH);
  return Math.max(0, Math.min(full, grown, length * 0.5));
}

/** End points, control point and stroke width of an arrow, all in stage pixels. */
export interface TaperedArrowInput {
  x1: number;
  y1: number;
  cpX: number;
  cpY: number;
  x2: number;
  y2: number;
  strokeWidth: number;
}

/** A tapered arrow as one closed outline, plus the measurements it was built from. */
export interface TaperedArrowOutline {
  /** Closed polygon as a flat [x, y, ...] list; empty when the arrow has no length. */
  outline: number[];
  /** Centre line from the tail to the tip, flat [x, y, ...]; used for the hit area and glow. */
  centerline: number[];
  headLength: number;
  headHalfWidth: number;
  /** Full shaft width at the tail. */
  tailWidth: number;
  /** Full shaft width where the shaft meets the head. */
  shaftWidth: number;
  /** Centre of the head's base, where the shaft ends. */
  shaftEnd: { x: number; y: number };
  headBaseLeft: { x: number; y: number };
  headBaseRight: { x: number; y: number };
}

/**
 * Build a filled arrow whose shaft follows the quadratic bezier tail → control → tip, tapering
 * from a rounded tail to a triangular head sized from the stroke width. Shaft and head form a
 * single outline (left side, head, right side, tail cap), so a translucent arrow has no darker
 * overlap where they meet. Degenerate input (zero length, non-finite values) gives an empty
 * outline instead of throwing.
 */
export function buildTaperedArrowOutline({
  x1,
  y1,
  cpX,
  cpY,
  x2,
  y2,
  strokeWidth,
}: TaperedArrowInput): TaperedArrowOutline {
  const allFinite = [x1, y1, cpX, cpY, x2, y2].every(Number.isFinite);
  const tip = allFinite ? { x: x2, y: y2 } : { x: 0, y: 0 };
  const empty: TaperedArrowOutline = {
    outline: [],
    centerline: [],
    headLength: 0,
    headHalfWidth: 0,
    tailWidth: 0,
    shaftWidth: 0,
    shaftEnd: tip,
    headBaseLeft: tip,
    headBaseRight: tip,
  };
  if (!allFinite) return empty;

  const totalLength = approximateBezierLength(x1, y1, cpX, cpY, x2, y2);
  if (!(totalLength > 1e-6)) return empty;

  const w = Number.isFinite(strokeWidth) && strokeWidth > 0 ? strokeWidth : 1;
  const headLength = getTaperedHeadLength(w, totalLength);
  const headHalfWidth = headLength * TAPERED_ARROW.headHalfWidthRatio;
  // On short arrows the head shrinks; the shaft narrows with it so the head stays readable.
  const shaftWidth = Math.min(w, headHalfWidth);
  const tailWidth = shaftWidth * TAPERED_ARROW.tailWidthRatio;

  // Head direction: the curve's tangent at the tip, falling back to the chord when the control
  // point sits on the tip.
  let ux = x2 - cpX;
  let uy = y2 - cpY;
  if (Math.hypot(ux, uy) < 1e-9) {
    ux = x2 - x1;
    uy = y2 - y1;
  }
  const uLength = Math.hypot(ux, uy) || 1;
  ux /= uLength;
  uy /= uLength;
  const nx = -uy;
  const ny = ux;

  const shaftEnd = { x: x2 - ux * headLength, y: y2 - uy * headLength };
  const headBaseLeft = { x: shaftEnd.x + nx * headHalfWidth, y: shaftEnd.y + ny * headHalfWidth };
  const headBaseRight = { x: shaftEnd.x - nx * headHalfWidth, y: shaftEnd.y - ny * headHalfWidth };

  // Shaft centre line: the curve up to where the head starts, eased onto the head's axis so a
  // bent arrow meets its head without a step.
  const { t: shaftT } = shortenBezierEnd(x1, y1, cpX, cpY, x2, y2, headLength);
  const samples = TAPERED_ARROW.shaftSamples;
  const raw = calculateBezierPoints(x1, y1, cpX, cpY, x2, y2, samples, Math.min(1, shaftT));
  const driftX = shaftEnd.x - raw[samples * 2];
  const driftY = shaftEnd.y - raw[samples * 2 + 1];
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const ease = (i / samples) ** 3;
    xs.push(raw[i * 2] + driftX * ease);
    ys.push(raw[i * 2 + 1] + driftY * ease);
  }

  // Cumulative distance, for a taper that is linear in length rather than in t.
  const distances = [0];
  for (let i = 1; i <= samples; i++) {
    distances.push(distances[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  }
  const shaftLength = distances[samples];

  const left: number[] = [];
  const right: number[] = [];
  let prevDx = ux;
  let prevDy = uy;
  let tailAngle = 0;
  for (let i = 0; i <= samples; i++) {
    let dx: number;
    let dy: number;
    if (i === samples) {
      dx = ux;
      dy = uy;
    } else {
      const from = Math.max(0, i - 1);
      dx = xs[i + 1] - xs[from];
      dy = ys[i + 1] - ys[from];
    }
    const length = Math.hypot(dx, dy);
    if (length > 1e-9) {
      dx /= length;
      dy /= length;
    } else {
      dx = prevDx;
      dy = prevDy;
    }
    prevDx = dx;
    prevDy = dy;
    if (i === 0) tailAngle = Math.atan2(dy, dx);

    const fraction = shaftLength > 0 ? distances[i] / shaftLength : i / samples;
    const half = (tailWidth + (shaftWidth - tailWidth) * fraction) / 2;
    left.push(xs[i] - dy * half, ys[i] + dx * half);
    right.push(xs[i] + dy * half, ys[i] - dx * half);
  }

  const outline: number[] = [...left];
  outline.push(headBaseLeft.x, headBaseLeft.y, x2, y2, headBaseRight.x, headBaseRight.y);
  for (let i = samples; i >= 0; i--) outline.push(right[i * 2], right[i * 2 + 1]);

  // Rounded tail: half circle from the right side, around the back, to the left side.
  const tailRadius = tailWidth / 2;
  const capSegments = TAPERED_ARROW.tailCapSegments;
  for (let k = 1; k < capSegments; k++) {
    const angle = tailAngle - Math.PI / 2 - (Math.PI * k) / capSegments;
    outline.push(xs[0] + tailRadius * Math.cos(angle), ys[0] + tailRadius * Math.sin(angle));
  }

  const centerline: number[] = [];
  for (let i = 0; i <= samples; i++) centerline.push(xs[i], ys[i]);
  centerline.push(x2, y2);

  return {
    outline,
    centerline,
    headLength,
    headHalfWidth,
    tailWidth,
    shaftWidth,
    shaftEnd,
    headBaseLeft,
    headBaseRight,
  };
}
