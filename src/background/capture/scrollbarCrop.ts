// Pure helpers for cropping browser scrollbar gutters out of captureVisibleTab tiles.

export interface TileCropBox {
  /** Pixel width of the content area inside a tile. */
  width: number;
  /** Pixel height of the content area inside a tile. */
  height: number;
  /** Image pixels per CSS pixel. */
  scale: number;
}

export interface ViewportBoxMetrics {
  /** window.innerWidth/innerHeight: the viewport including any scrollbars. */
  innerWidth: number;
  innerHeight: number;
  /** documentElement.clientWidth/clientHeight: the viewport without scrollbars. */
  clientWidth: number;
  clientHeight: number;
}

/**
 * Returns the region of a tile that excludes scrollbar gutters (right and bottom edge),
 * or null when the tile is already gutter free or the inputs are unusable.
 * The scale comes from the real image width, so fractional device pixel ratios stay right.
 */
export const computeTileCropBox = (
  metrics: ViewportBoxMetrics,
  imageWidth: number,
  imageHeight: number
): TileCropBox | null => {
  const { innerWidth, innerHeight, clientWidth, clientHeight } = metrics;
  const valid = [innerWidth, innerHeight, clientWidth, clientHeight, imageWidth, imageHeight].every(
    (value) => Number.isFinite(value) && value > 0
  );
  if (!valid) return null;

  const gutterX = clientWidth < innerWidth;
  const gutterY = clientHeight < innerHeight;
  if (!gutterX && !gutterY) return null;

  const scale = imageWidth / innerWidth;
  const width = gutterX ? Math.round(clientWidth * scale) : imageWidth;
  const height = gutterY ? Math.round(clientHeight * scale) : imageHeight;
  return {
    width: Math.max(1, Math.min(imageWidth, width)),
    height: Math.max(1, Math.min(imageHeight, height)),
    scale,
  };
};
