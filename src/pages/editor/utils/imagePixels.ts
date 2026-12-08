// Read access to the working image's pixels, for fitting highlights to text and choosing the
// marker for dark UIs. One readable canvas per image, made on first use.
import type { PixelWindow } from './textBand';

const canvases = new WeakMap<CanvasImageSource, CanvasRenderingContext2D | null>();

const getReadableContext = (image: HTMLImageElement): CanvasRenderingContext2D | null => {
  if (canvases.has(image)) return canvases.get(image) ?? null;
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  let context: CanvasRenderingContext2D | null = null;
  if (width > 0 && height > 0) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(image, 0, 0);
  }
  canvases.set(image, context);
  return context;
};

/** The image pixels inside `rect` (image px, clamped to the image), or null when unreadable. */
export const readImageWindow = (
  image: HTMLImageElement | null,
  rect: { x: number; y: number; width: number; height: number }
): PixelWindow | null => {
  if (!image) return null;
  const context = getReadableContext(image);
  if (!context) return null;
  const imageWidth = context.canvas.width;
  const imageHeight = context.canvas.height;
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const right = Math.min(imageWidth, Math.ceil(rect.x + rect.width));
  const bottom = Math.min(imageHeight, Math.ceil(rect.y + rect.height));
  if (right <= x || bottom <= y) return null;
  try {
    const data = context.getImageData(x, y, right - x, bottom - y);
    return { data: data.data, width: data.width, height: data.height, x, y };
  } catch {
    // A tainted image can't be read; the highlighter then falls back to the plain band.
    return null;
  }
};
