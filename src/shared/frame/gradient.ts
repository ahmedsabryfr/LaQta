// Undithered linear gradient rasteriser.
//
// Canvas gradients are dithered by Skia, which adds per-pixel noise that PNG cannot compress
// (framed PNG exports were 5-8x the size of unframed ones). The frame gradients are shallow
// (tens of levels across thousands of pixels), so a plain rounded gradient looks identical and
// compresses like a solid fill. Pixels are computed here and written with putImageData, which
// bypasses the dithering.

export interface LinearGradientSpec {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  colorA: readonly [number, number, number];
  colorB: readonly [number, number, number];
}

// Number of colour steps along the gradient. At 4096 steps the quantisation error stays
// below 0.07 of a level for any 8-bit channel range.
const LUT_SIZE = 4096;

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/** Packs opaque RGB into a Uint32 whose byte order matches RGBA memory layout. */
export const packRgb = (r: number, g: number, b: number): number =>
  IS_LITTLE_ENDIAN
    ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
    : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;

/** Parses #rgb / #rrggbb. Returns null for anything else (named colours, rgba(), ...). */
export const parseHexColor = (value: string): [number, number, number] | null => {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) hex = hex.replace(/./g, '$&$&');
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Builds a table of packed, integer-rounded colours sampled at the centre of each step. */
export const buildGradientLut = (
  colorA: readonly [number, number, number],
  colorB: readonly [number, number, number],
  size = LUT_SIZE
): Uint32Array => {
  const lut = new Uint32Array(size);
  for (let i = 0; i < size; i += 1) {
    const t = (i + 0.5) / size;
    lut[i] = packRgb(
      Math.round(colorA[0] + (colorB[0] - colorA[0]) * t),
      Math.round(colorA[1] + (colorB[1] - colorA[1]) * t),
      Math.round(colorA[2] + (colorB[2] - colorA[2]) * t)
    );
  }
  return lut;
};

/**
 * Fills `out` (width * rows packed pixels) with the gradient for the canvas region whose top-left
 * pixel is (originX, originY). Pixel centres are sampled, matching canvas gradient semantics, and
 * t is clamped to [0, 1] outside the gradient line. No dithering: each pixel maps to one table entry.
 */
export const fillGradientPixels = (
  out: Uint32Array,
  lut: Uint32Array,
  spec: LinearGradientSpec,
  originX: number,
  originY: number,
  width: number,
  rows: number
): void => {
  const dx = spec.x1 - spec.x0;
  const dy = spec.y1 - spec.y0;
  const lenSq = dx * dx + dy * dy;
  const last = lut.length - 1;
  if (lenSq === 0) {
    out.fill(lut[last], 0, width * rows);
    return;
  }
  const size = lut.length;
  const stepX = (dx / lenSq) * size;
  const stepY = (dy / lenSq) * size;
  const base = (-(spec.x0 * dx + spec.y0 * dy) / lenSq) * size;
  let o = 0;
  if (dy === 0) {
    // Axis-aligned along x: every row is identical, so compute one and copy it.
    for (let x = 0; x < width; x += 1) {
      const i = Math.floor(base + (originX + x + 0.5) * stepX);
      out[x] = lut[i < 0 ? 0 : i > last ? last : i];
    }
    for (let r = 1; r < rows; r += 1) out.copyWithin(r * width, 0, width);
    return;
  }
  for (let r = 0; r < rows; r += 1) {
    let t = base + (originY + r + 0.5) * stepY + (originX + 0.5) * stepX;
    for (let x = 0; x < width; x += 1) {
      const i = Math.floor(t);
      out[o] = lut[i < 0 ? 0 : i > last ? last : i];
      o += 1;
      t += stepX;
    }
  }
};
