// File size estimate for the Export panel. A few tiles of the image are encoded at the output
// scale with the chosen format and quality; their bytes per pixel, times the output pixels, is
// the estimate. The frame is estimated the same way from a small render of it.

/** Side of one sample tile, in output pixels. */
export const SAMPLE_TILE_SIZE = 256;
/** Tiles sampled across the image. */
export const SAMPLE_TILE_COUNT = 4;

export interface SampleRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where to sample an output of `width` x `height`: the whole image when it is no bigger than the
 * tiles together, otherwise tiles centred in a 2 x 2 grid (or a column or row for long images),
 * so a page's header, body and footer all count.
 */
export const pickSampleTiles = (
  width: number,
  height: number,
  tile = SAMPLE_TILE_SIZE,
  count = SAMPLE_TILE_COUNT
): SampleRect[] => {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (w * h <= tile * tile * count) return [{ x: 0, y: 0, width: w, height: h }];
  const tileW = Math.min(tile, w);
  const tileH = Math.min(tile, h);
  // Tall images sample down a column, wide ones along a row, the rest a grid.
  const aspect = h / w;
  const columns = aspect >= 3 ? 1 : aspect <= 1 / 3 ? count : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const rects: SampleRect[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns && rects.length < count; column += 1) {
      const cx = ((column + 0.5) / columns) * w;
      const cy = ((row + 0.5) / rows) * h;
      rects.push({
        x: Math.round(Math.min(w - tileW, Math.max(0, cx - tileW / 2))),
        y: Math.round(Math.min(h - tileH, Math.max(0, cy - tileH / 2))),
        width: tileW,
        height: tileH,
      });
    }
  }
  return rects;
};

/** Container overhead (headers, chunks) added once per file. */
export const FILE_OVERHEAD_BYTES = 1024;

export interface ExportEstimateInput {
  imagePixels: number;
  imageBytesPerPixel: number;
  /** Pixels the frame adds around the image; 0 without a frame. */
  framePixels?: number;
  frameBytesPerPixel?: number;
}

/** Estimated file size in bytes. */
export const estimateExportBytes = ({
  imagePixels,
  imageBytesPerPixel,
  framePixels = 0,
  frameBytesPerPixel = 0,
}: ExportEstimateInput): number => {
  const image = Math.max(0, imagePixels) * Math.max(0, imageBytesPerPixel);
  const frame = Math.max(0, framePixels) * Math.max(0, frameBytesPerPixel);
  return Math.round(image + frame + FILE_OVERHEAD_BYTES);
};

/** "≈ 1.6 MB", "≈ 840 KB": decimal units, as file managers show them. */
export const formatEstimatedBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1_000_000) {
    const mb = bytes / 1_000_000;
    return `≈ ${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
  }
  return `≈ ${Math.max(1, Math.round(bytes / 1000))} KB`;
};
