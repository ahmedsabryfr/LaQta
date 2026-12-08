// Thumbnails for the Recent edits grid. The geometry is pure; the render decodes and scales with
// createImageBitmap and encodes with OffscreenCanvas, so the heavy work stays off the main thread.

/** A card is about 240 × 150 CSS px; twice that stays sharp on 2× screens. */
export const THUMBNAIL_WIDTH = 480;
export const THUMBNAIL_HEIGHT = 300;
const THUMBNAIL_QUALITY = 0.8;

export interface ThumbnailGeometry {
  /** Source region, in image pixels. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Thumbnail size, in pixels. */
  width: number;
  height: number;
}

/**
 * Fills the thumbnail box the way `object-fit: cover` would, never scaling up. Tall images keep
 * their top (the header of a full-page capture is what people recognise); wide ones keep their
 * middle.
 */
export const getThumbnailGeometry = (
  imageWidth: number,
  imageHeight: number,
  boxWidth = THUMBNAIL_WIDTH,
  boxHeight = THUMBNAIL_HEIGHT
): ThumbnailGeometry | null => {
  if (!(imageWidth > 0 && imageHeight > 0 && boxWidth > 0 && boxHeight > 0)) return null;
  const scale = Math.min(1, Math.max(boxWidth / imageWidth, boxHeight / imageHeight));
  const sw = Math.min(imageWidth, Math.round(boxWidth / scale));
  const sh = Math.min(imageHeight, Math.round(boxHeight / scale));
  return {
    sx: Math.floor((imageWidth - sw) / 2),
    sy: 0,
    sw,
    sh,
    width: Math.max(1, Math.min(boxWidth, Math.round(sw * scale))),
    height: Math.max(1, Math.min(boxHeight, Math.round(sh * scale))),
  };
};

/** A small WebP of the image, or null where the browser lacks the APIs. */
export const renderThumbnail = async (
  image: Blob,
  imageWidth: number,
  imageHeight: number
): Promise<Blob | null> => {
  if (typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    return null;
  }
  const geometry = getThumbnailGeometry(imageWidth, imageHeight);
  if (!geometry) return null;
  const { sx, sy, sw, sh, width, height } = geometry;
  const bitmap = await createImageBitmap(image, sx, sy, sw, sh, {
    resizeWidth: width,
    resizeHeight: height,
    resizeQuality: 'medium',
  });
  try {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    return await canvas.convertToBlob({ type: 'image/webp', quality: THUMBNAIL_QUALITY });
  } finally {
    bitmap.close();
  }
};

/** Runs `task` when the page is idle (or soon, where idle callbacks are missing). */
export const whenIdle = (task: () => void, timeoutMs = 2000) => {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(task, { timeout: timeoutMs });
    return () => cancelIdleCallback(handle);
  }
  const handle = setTimeout(task, 200);
  return () => clearTimeout(handle);
};
