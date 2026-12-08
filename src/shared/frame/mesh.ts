// Mesh-gradient backgrounds: a few colour points blended smoothly across the canvas.
//
// Each point pulls the colour towards its own with a gaussian weight; the weights are normalised,
// so every pixel is a convex mix of the points. Mixing happens in OKLab, which keeps the
// crossings between hues clean instead of passing through muddy grey.
//
// The field is smooth (its features are hundreds of pixels wide), so it is evaluated on a coarse
// grid and bilinearly upsampled per pixel. Pixels are integer rounded with no dithering, like
// gradient.ts, so PNG compresses them well.

import { packRgb, parseHexColor } from './gradient';
import type { FrameMeshPoint } from '../frameTokens';

type Vec3 = [number, number, number];

/** Longest side of the evaluation grid, in nodes. */
const GRID_NODES_LONG_SIDE = 96;
/** The grid never gets finer than this many pixels per cell. */
const GRID_STEP_MIN = 8;
const DEFAULT_SPREAD = 0.32;

const srgbToLinear = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

const linearToSrgb = (v: number): number => {
  const c = v <= 0 ? 0 : v >= 1 ? 1 : v;
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
};

const rgbToOklab = ([r8, g8, b8]: readonly number[]): Vec3 => {
  const r = srgbToLinear(r8);
  const g = srgbToLinear(g8);
  const b = srgbToLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/** OKLab to sRGB in 0..255 floats (not rounded). */
const oklabToRgb = ([L, A, B]: readonly number[]): Vec3 => {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
};

interface PreparedMesh {
  xs: Float64Array;
  ys: Float64Array;
  labs: Vec3[];
  /** -1 / (2 sigma^2) in canvas pixels. */
  falloff: number;
}

const prepareMesh = (
  points: readonly FrameMeshPoint[],
  spread: number | undefined,
  width: number,
  height: number
): PreparedMesh | null => {
  const parsed = points
    .map((p) => ({ p, rgb: parseHexColor(p.color) }))
    .filter((e): e is { p: FrameMeshPoint; rgb: [number, number, number] } => e.rgb !== null);
  if (parsed.length === 0) return null;
  const sigma = Math.max(1, (spread ?? DEFAULT_SPREAD) * Math.hypot(width, height));
  return {
    xs: Float64Array.from(parsed, (e) => e.p.x * width),
    ys: Float64Array.from(parsed, (e) => e.p.y * height),
    labs: parsed.map((e) => rgbToOklab(e.rgb)),
    falloff: -1 / (2 * sigma * sigma),
  };
};

const evaluatePrepared = (mesh: PreparedMesh, x: number, y: number): Vec3 => {
  const { xs, ys, labs, falloff } = mesh;
  // Subtract the largest exponent so the weights never all underflow to zero far from points.
  let maxE = -Infinity;
  const exps = new Float64Array(xs.length);
  for (let i = 0; i < xs.length; i += 1) {
    const dx = x - xs[i];
    const dy = y - ys[i];
    exps[i] = (dx * dx + dy * dy) * falloff;
    if (exps[i] > maxE) maxE = exps[i];
  }
  let sum = 0;
  let L = 0;
  let A = 0;
  let B = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const w = Math.exp(exps[i] - maxE);
    sum += w;
    L += labs[i][0] * w;
    A += labs[i][1] * w;
    B += labs[i][2] * w;
  }
  return oklabToRgb([L / sum, A / sum, B / sum]);
};

/** Exact mesh colour at canvas point (x, y), as 0..255 floats. */
export const evaluateMeshColor = (
  points: readonly FrameMeshPoint[],
  spread: number | undefined,
  width: number,
  height: number,
  x: number,
  y: number
): Vec3 | null => {
  const mesh = prepareMesh(points, spread, Math.max(1, width), Math.max(1, height));
  return mesh ? evaluatePrepared(mesh, x, y) : null;
};

export interface MeshRaster {
  /**
   * Fills `out` (w * rows packed pixels) with the mesh for the canvas region whose top-left
   * pixel is (originX, originY).
   */
  fill: (out: Uint32Array, originX: number, originY: number, w: number, rows: number) => void;
}

/**
 * Evaluates the mesh on a coarse grid for a width x height canvas and returns a filler that
 * upsamples it bilinearly. The grid costs about 96 x 96 evaluations whatever the canvas size.
 */
export const createMeshRaster = (
  points: readonly FrameMeshPoint[],
  spread: number | undefined,
  width: number,
  height: number
): MeshRaster | null => {
  const mesh = prepareMesh(points, spread, width, height);
  if (!mesh) return null;
  const step = Math.max(GRID_STEP_MIN, Math.ceil(Math.max(width, height) / GRID_NODES_LONG_SIDE));
  // Node i sits at pixel-centre coordinate i * step; one extra node covers the far edge.
  const gw = Math.ceil(width / step) + 2;
  const gh = Math.ceil(height / step) + 2;
  const grid = new Float32Array(gw * gh * 3);
  for (let j = 0; j < gh; j += 1) {
    for (let i = 0; i < gw; i += 1) {
      const [r, g, b] = evaluatePrepared(mesh, i * step, j * step);
      const o = (j * gw + i) * 3;
      grid[o] = r;
      grid[o + 1] = g;
      grid[o + 2] = b;
    }
  }
  // Horizontal interpolation index and fraction per canvas column, shared by every row.
  const colIndex = new Int32Array(width);
  const colFrac = new Float32Array(width);
  for (let x = 0; x < width; x += 1) {
    const u = (x + 0.5) / step;
    const i0 = Math.min(gw - 2, Math.floor(u));
    colIndex[x] = i0 * 3;
    colFrac[x] = u - i0;
  }
  const rowBuf = new Float32Array(gw * 3);

  const fill: MeshRaster['fill'] = (out, originX, originY, w, rows) => {
    let o = 0;
    for (let r = 0; r < rows; r += 1) {
      const v = (originY + r + 0.5) / step;
      const j0 = Math.min(gh - 2, Math.floor(v));
      const fy = v - j0;
      const top = j0 * gw * 3;
      const bottom = top + gw * 3;
      for (let k = 0; k < gw * 3; k += 1) {
        rowBuf[k] = grid[top + k] + (grid[bottom + k] - grid[top + k]) * fy;
      }
      for (let x = originX; x < originX + w; x += 1) {
        const c = colIndex[x];
        const f = colFrac[x];
        const red = rowBuf[c] + (rowBuf[c + 3] - rowBuf[c]) * f;
        const green = rowBuf[c + 1] + (rowBuf[c + 4] - rowBuf[c + 1]) * f;
        const blue = rowBuf[c + 2] + (rowBuf[c + 5] - rowBuf[c + 2]) * f;
        out[o] = packRgb((red + 0.5) | 0, (green + 0.5) | 0, (blue + 0.5) | 0);
        o += 1;
      }
    }
  };
  return { fill };
};
