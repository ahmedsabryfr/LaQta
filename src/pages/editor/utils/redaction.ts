// Blur and pixelate redaction, computed from the source image at image resolution.
// The result is opaque inside the box, so nothing of the sharp image can show through.
import type { BlurStyle } from '@/types/annotation';

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Default strength for shapes saved without one. */
export const DEFAULT_REDACTION_STRENGTH = 24;
const MIN_BLUR_RADIUS = 4;
const MIN_PIXEL_BLOCK = 2;
/** Blur radius floor, as a fraction of the box's short side. */
const BLUR_RADIUS_PER_SHORT_SIDE = 0.6;
/** Pixel block floor for line-shaped boxes, as a fraction of the short side. */
const PIXEL_BLOCK_PER_SHORT_SIDE = 0.5;
/** A box at least this many times longer than it is tall counts as line-shaped. */
const LINE_SHAPE_ASPECT = 3;
/** Canvas blur() takes a standard deviation; a radius covers about two of them. */
const BLUR_SIGMA_PER_RADIUS = 0.5;
/** Source pixels sampled beyond the box edge, in blur radii. */
const BLUR_SAMPLE_MARGIN_RADII = 2;

/**
 * An edge this close to a pixel line counts as on it. Converting screen points to image pixels
 * leaves float noise (an edge at 164.99999 means 165), which must not grow the box a pixel.
 */
const PIXEL_EDGE_TOLERANCE = 0.01;

/**
 * A box grown outward to whole image pixels, so it covers at least every pixel the drawn box
 * touches. Redaction shapes are stored this way: the stored box, its outline and the pixels the
 * export changes are then the same rectangle.
 */
export const snapRedactionBox = (box: PixelBox): PixelBox => {
  const left = Math.floor(box.x + PIXEL_EDGE_TOLERANCE);
  const top = Math.floor(box.y + PIXEL_EDGE_TOLERANCE);
  const right = Math.max(left + 1, Math.ceil(box.x + box.width - PIXEL_EDGE_TOLERANCE));
  const bottom = Math.max(top + 1, Math.ceil(box.y + box.height - PIXEL_EDGE_TOLERANCE));
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/**
 * The redaction box in whole image pixels: grown outward to the pixel grid, then clipped to
 * the image. Whole pixels keep the export free of half-covered edge pixels.
 */
export const getRedactionPixelBox = (
  box: PixelBox,
  imageWidth: number,
  imageHeight: number
): PixelBox | null => {
  const snapped = snapRedactionBox(box);
  const left = Math.max(0, snapped.x);
  const top = Math.max(0, snapped.y);
  const right = Math.min(Math.floor(imageWidth), snapped.x + snapped.width);
  const bottom = Math.min(Math.floor(imageHeight), snapped.y + snapped.height);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
};

export interface RedactionStrength {
  /** Gaussian blur radius in image pixels. */
  blurRadius: number;
  /** Pixelate block size in image pixels. */
  blockSize: number;
}

/**
 * Strength actually applied. The stored strength is a minimum the box can raise: a blur radius
 * under ~0.6 of a text line's height leaves the line readable, and so does a pixel block much
 * under half of it.
 */
export const getRedactionStrength = (
  storedStrength: number | undefined,
  boxWidth: number,
  boxHeight: number
): RedactionStrength => {
  const strength =
    typeof storedStrength === 'number' && Number.isFinite(storedStrength) && storedStrength > 0
      ? storedStrength
      : DEFAULT_REDACTION_STRENGTH;
  const shortSide = Math.max(1, Math.min(boxWidth, boxHeight));
  const longSide = Math.max(boxWidth, boxHeight);
  const isLineShaped = longSide >= shortSide * LINE_SHAPE_ASPECT;

  const blurRadius = Math.max(MIN_BLUR_RADIUS, strength, shortSide * BLUR_RADIUS_PER_SHORT_SIDE);
  const baseBlock = Math.max(MIN_PIXEL_BLOCK, Math.round(strength / 2));
  const blockSize = isLineShaped
    ? Math.max(baseBlock, Math.ceil(shortSide * PIXEL_BLOCK_PER_SHORT_SIDE))
    : baseBlock;

  return { blurRadius, blockSize };
};

export const getBlurSigma = (blurRadius: number) => blurRadius * BLUR_SIGMA_PER_RADIUS;

/** The source region a blur samples: the box plus two radii, clipped to the image. */
export const getBlurSampleBox = (
  box: PixelBox,
  blurRadius: number,
  imageWidth: number,
  imageHeight: number
): PixelBox => {
  const margin = Math.ceil(blurRadius * BLUR_SAMPLE_MARGIN_RADII);
  const left = Math.max(0, box.x - margin);
  const top = Math.max(0, box.y - margin);
  const right = Math.min(Math.floor(imageWidth), box.x + box.width + margin);
  const bottom = Math.min(Math.floor(imageHeight), box.y + box.height + margin);
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/**
 * Sets every alpha to 255. Canvas pixel data is unpremultiplied, so a pixel the blur mixed with
 * transparency already holds the average of its opaque neighbours; only its alpha is wrong.
 */
export const forceOpaque = (data: Uint8ClampedArray) => {
  for (let index = 3; index < data.length; index += 4) {
    data[index] = 255;
  }
};

/**
 * Averages `source` (a `sourceWidth` x `sourceHeight` RGBA buffer) in `blockSize` blocks that
 * start at the source origin, and writes the first `outWidth` x `outHeight` pixels, opaque, to
 * `out`. Blocks cut by the box edge still average their full extent in the source.
 */
export const pixelateInto = (
  source: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  out: Uint8ClampedArray,
  outWidth: number,
  outHeight: number,
  blockSize: number
) => {
  const size = Math.max(1, Math.round(blockSize));
  for (let blockY = 0; blockY < outHeight; blockY += size) {
    for (let blockX = 0; blockX < outWidth; blockX += size) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      const sampleBottom = Math.min(blockY + size, sourceHeight);
      const sampleRight = Math.min(blockX + size, sourceWidth);
      for (let y = blockY; y < sampleBottom; y += 1) {
        for (let x = blockX; x < sampleRight; x += 1) {
          const index = (y * sourceWidth + x) * 4;
          red += source[index];
          green += source[index + 1];
          blue += source[index + 2];
          count += 1;
        }
      }
      if (count === 0) continue;
      red /= count;
      green /= count;
      blue /= count;
      const fillBottom = Math.min(blockY + size, outHeight);
      const fillRight = Math.min(blockX + size, outWidth);
      for (let y = blockY; y < fillBottom; y += 1) {
        for (let x = blockX; x < fillRight; x += 1) {
          const index = (y * outWidth + x) * 4;
          out[index] = red;
          out[index + 1] = green;
          out[index + 2] = blue;
          out[index + 3] = 255;
        }
      }
    }
  }
};

const createCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Failed to get redaction context');
  return { canvas, ctx };
};

const releaseCanvas = (canvas: HTMLCanvasElement) => {
  canvas.width = 0;
  canvas.height = 0;
};

interface RenderRedactionArgs {
  image: CanvasImageSource;
  imageWidth: number;
  imageHeight: number;
  box: PixelBox;
  style: BlurStyle;
  strength: RedactionStrength;
}

/** Renders the redaction for a whole-pixel `box` as an opaque canvas of the box's size. */
export const renderRedaction = ({
  image,
  imageWidth,
  imageHeight,
  box,
  style,
  strength,
}: RenderRedactionArgs): HTMLCanvasElement => {
  const output = createCanvas(box.width, box.height);

  if (style === 'pixelate') {
    const block = Math.max(1, Math.round(strength.blockSize));
    const sampleWidth = Math.min(
      Math.ceil(box.width / block) * block,
      Math.floor(imageWidth) - box.x
    );
    const sampleHeight = Math.min(
      Math.ceil(box.height / block) * block,
      Math.floor(imageHeight) - box.y
    );
    const sample = createCanvas(sampleWidth, sampleHeight);
    try {
      sample.ctx.drawImage(
        image,
        box.x,
        box.y,
        sampleWidth,
        sampleHeight,
        0,
        0,
        sampleWidth,
        sampleHeight
      );
      const source = sample.ctx.getImageData(0, 0, sampleWidth, sampleHeight);
      const out = output.ctx.createImageData(box.width, box.height);
      pixelateInto(source.data, sampleWidth, sampleHeight, out.data, box.width, box.height, block);
      output.ctx.putImageData(out, 0, 0);
    } finally {
      releaseCanvas(sample.canvas);
    }
    return output.canvas;
  }

  const sampleBox = getBlurSampleBox(box, strength.blurRadius, imageWidth, imageHeight);
  const sample = createCanvas(sampleBox.width, sampleBox.height);
  try {
    sample.ctx.filter = `blur(${getBlurSigma(strength.blurRadius)}px)`;
    sample.ctx.drawImage(
      image,
      sampleBox.x,
      sampleBox.y,
      sampleBox.width,
      sampleBox.height,
      0,
      0,
      sampleBox.width,
      sampleBox.height
    );
    const blurred = sample.ctx.getImageData(
      box.x - sampleBox.x,
      box.y - sampleBox.y,
      box.width,
      box.height
    );
    forceOpaque(blurred.data);
    output.ctx.putImageData(blurred, 0, 0);
  } finally {
    releaseCanvas(sample.canvas);
  }
  return output.canvas;
};
