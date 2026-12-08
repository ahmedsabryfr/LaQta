// Analytic ambient shadow.
//
// A canvas shadowBlur with a wide radius is the slowest step of the frame (tens of ms at 2x), so
// the wide shadow is computed here instead and blended into the backdrop pixels before they are
// written. A gaussian blur of a rectangle is separable: its coverage is the product of two 1D
// erf profiles. The window's rounded corners (14 CSS px) are far smaller than the blur (sigma
// 28 CSS px), so treating the card as a rectangle is visually exact.

import { packRgb } from './gradient';

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
/** Shadow coverage below this is not worth blending (under half an 8-bit level). */
const ALPHA_EPSILON = 1 / 1024;

/** Abramowitz-Stegun 7.1.26, absolute error below 1.5e-7. */
const erf = (x: number): number => {
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-a * a);
  return sign * y;
};

/** Share of a unit box [lo, hi] that a gaussian of `sigma` centred at `p` covers. */
const boxProfile = (p: number, lo: number, hi: number, sigma: number): number => {
  const k = 1 / (sigma * Math.SQRT2);
  return 0.5 * (erf((hi - p) * k) - erf((lo - p) * k));
};

export interface AmbientShadowSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Gaussian sigma in canvas px (canvas shadowBlur / 2). */
  sigma: number;
  /** Shadow colour and its peak opacity. */
  rgb: readonly [number, number, number];
  alpha: number;
}

export interface AmbientShadow {
  /** Blends the shadow into packed pixels `out` for the region at (originX, originY). */
  apply: (out: Uint32Array, originX: number, originY: number, w: number, rows: number) => void;
}

export const createAmbientShadow = (
  spec: AmbientShadowSpec,
  canvasWidth: number
): AmbientShadow | null => {
  const { x, y, width, height, sigma, rgb, alpha } = spec;
  if (!(alpha > 0) || !(sigma > 0) || width <= 0 || height <= 0) return null;
  const column = new Float32Array(canvasWidth);
  let firstCol = canvasWidth;
  let lastCol = -1;
  for (let c = 0; c < canvasWidth; c += 1) {
    column[c] = boxProfile(c + 0.5, x, x + width, sigma);
    if (column[c] * alpha >= ALPHA_EPSILON) {
      if (c < firstCol) firstCol = c;
      lastCol = c;
    }
  }
  const [sr, sg, sb] = rgb;
  const apply: AmbientShadow['apply'] = (out, originX, originY, w, rows) => {
    const from = Math.max(originX, firstCol);
    const to = Math.min(originX + w - 1, lastCol);
    if (from > to) return;
    for (let r = 0; r < rows; r += 1) {
      const rowAlpha = alpha * boxProfile(originY + r + 0.5, y, y + height, sigma);
      if (rowAlpha < ALPHA_EPSILON) continue;
      let o = r * w + (from - originX);
      for (let c = from; c <= to; c += 1, o += 1) {
        const a = rowAlpha * column[c];
        if (a < ALPHA_EPSILON) continue;
        const px = out[o];
        const pr = IS_LITTLE_ENDIAN ? px & 255 : px >>> 24;
        const pg = IS_LITTLE_ENDIAN ? (px >>> 8) & 255 : (px >>> 16) & 255;
        const pb = IS_LITTLE_ENDIAN ? (px >>> 16) & 255 : (px >>> 8) & 255;
        out[o] = packRgb(
          (pr + (sr - pr) * a + 0.5) | 0,
          (pg + (sg - pg) * a + 0.5) | 0,
          (pb + (sb - pb) * a + 0.5) | 0
        );
      }
    }
  };
  return { apply };
};

export interface ContactShadowSpec extends AmbientShadowSpec {
  radius: number;
}

/**
 * Tight shadow along the card edge. The blur is small next to the corner radius, so coverage is
 * the 1D gaussian edge profile of the signed distance to the (offset) rounded rectangle. Only a
 * ring a few sigma wide around the card is visited.
 */
export const createContactShadow = (spec: ContactShadowSpec): AmbientShadow | null => {
  const { x, y, width, height, sigma, rgb, alpha, radius } = spec;
  if (!(alpha > 0) || !(sigma > 0) || width <= 0 || height <= 0) return null;
  const reach = sigma * 4;
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const cx = x + width / 2;
  const cy = y + height / 2;
  const hx = width / 2 - r;
  const hy = height / 2 - r;
  const k = 1 / (sigma * Math.SQRT2);
  const [sr, sg, sb] = rgb;
  const apply: AmbientShadow['apply'] = (out, originX, originY, w, rows) => {
    const from = Math.max(originX, Math.floor(x - reach));
    const to = Math.min(originX + w - 1, Math.ceil(x + width + reach));
    if (from > to) return;
    for (let row = 0; row < rows; row += 1) {
      const py = originY + row + 0.5;
      if (py < y - reach || py > y + height + reach) continue;
      const qy = Math.abs(py - cy) - hy;
      // Rows away from the top and bottom edges only need the two side strips.
      const sidesOnly = qy < -reach;
      let o = row * w + (from - originX);
      for (let c = from; c <= to; c += 1, o += 1) {
        const px = c + 0.5;
        const qx = Math.abs(px - cx) - hx;
        if (sidesOnly && qx < -reach - r) continue;
        const ox = qx > 0 ? qx : 0;
        const oy = qy > 0 ? qy : 0;
        const d = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
        if (d > reach) continue;
        const a = alpha * 0.5 * (1 - erf(d * k));
        if (a < ALPHA_EPSILON) continue;
        const p = out[o];
        const pr = IS_LITTLE_ENDIAN ? p & 255 : p >>> 24;
        const pg = IS_LITTLE_ENDIAN ? (p >>> 8) & 255 : (p >>> 16) & 255;
        const pb = IS_LITTLE_ENDIAN ? (p >>> 16) & 255 : (p >>> 8) & 255;
        out[o] = packRgb(
          (pr + (sr - pr) * a + 0.5) | 0,
          (pg + (sg - pg) * a + 0.5) | 0,
          (pb + (sb - pb) * a + 0.5) | 0
        );
      }
    }
  };
  return { apply };
};
