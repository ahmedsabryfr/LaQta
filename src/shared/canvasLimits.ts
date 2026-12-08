// Every canvas / bitmap size limit used by capture, stitching, framing and export.
// Values are centralised here so related limits cannot drift apart.

/**
 * Largest width or height, in device pixels, of a single captured, framed or exported
 * bitmap. Chromium's texture / canvas ceiling is 16384 px per side; going above it makes
 * captureScreenshot or canvas drawing fail or return a blank image.
 */
export const MAX_CANVAS_SIDE = 16_384;

/**
 * Largest total pixel area of a single captured, framed or exported bitmap (268 million,
 * roughly 16384 x 16384). Chromium refuses canvases above this area, so it is a hard limit
 * rather than a memory preference.
 */
export const MAX_CANVAS_AREA = 268_000_000;

/**
 * Memory budget, in pixels, for canvases the editor and frame renderer keep alive while the
 * user works (40 MP is about 160 MB of RGBA). It is a soft budget well below the hard
 * browser limit so tab memory stays reasonable.
 */
export const MAX_WORKING_CANVAS_PIXELS = 40_000_000;

/** Pixel budget for a framed capture; the frame renderer downscales to fit it. */
export const MAX_FRAME_CANVAS_PIXELS = MAX_WORKING_CANVAS_PIXELS;

/** Pixel budget for a multi-image composition in the editor. */
export const MAX_COMPOSED_IMAGE_PIXELS = MAX_WORKING_CANVAS_PIXELS;

/**
 * Pixel budget for the retained crop snapshots in the editor's history, so
 * repeated cropping cannot exhaust memory.
 */
export const MAX_CROP_SNAPSHOT_PIXELS = MAX_WORKING_CANVAS_PIXELS;

/**
 * Per-side limit for a composed multi-image canvas. 32767 is the conservative maximum
 * side supported by Chromium/Skia (a signed 16-bit coordinate).
 */
export const MAX_COMPOSED_IMAGE_DIMENSION = 32_767;

/**
 * Per-side limit for a sequentially stitched full-page image before the user is warned.
 * Just under the 32767 Skia side limit, leaving headroom for rounding.
 */
export const MAX_STITCH_OUTPUT_DIMENSION = 32_000;

/**
 * Pixel limit for a sequentially stitched full-page image before the user is warned
 * (220 MP, below the 268 MP hard area limit, to leave room for encoding buffers).
 */
export const MAX_STITCH_OUTPUT_PIXELS = 220_000_000;

/**
 * Maximum page height, in CSS pixels, stitched by the native (captureVisibleTab)
 * full-page mode before the user is warned. That mode stitches in a content canvas and
 * is more memory hungry than the debugger path, hence the lower limit.
 */
export const MAX_NATIVE_STITCH_HEIGHT = 30_000;

/** Pixel limit (80 MP, about 320 MB of RGBA) for the native full-page stitch. */
export const MAX_NATIVE_STITCH_PIXELS = 80_000_000;

/**
 * Upper bound for a page height reported by a page during capture, in CSS pixels.
 * Guards against pages that grow without bound (infinite scroll).
 */
export const MAX_CAPTURE_PAGE_HEIGHT = 200_000;

/** Lowest scale the adaptive full-page scaler will pick. */
export const MIN_ADAPTIVE_FULL_PAGE_SCALE = 0.1;

/**
 * Widest adaptive full-page output, in device pixels. 10,080 is a 1440 CSS px window at 7x,
 * so the Max preset reaches its full 7x full-page scale on a 1440 px wide window.
 */
export const MAX_ADAPTIVE_FULL_PAGE_OUTPUT_WIDTH = 10_080;

/** Tallest adaptive full-page output, in device pixels. */
export const MAX_ADAPTIVE_FULL_PAGE_OUTPUT_HEIGHT = 30_000;

/** Pixel target (160 MP) the adaptive full-page scaler aims to stay under. */
export const TARGET_ADAPTIVE_FULL_PAGE_PIXELS = 160_000_000;
