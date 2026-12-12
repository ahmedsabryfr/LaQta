// Timing, retry and step-size constants for capture flows.

/**
 * Minimum gap between two captureVisibleTab calls. Chrome rate-limits that API to about
 * two calls per second, so 550 ms keeps us just under it.
 */
export const MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS = 550;

/** Retries for a captureVisibleTab call that hit the rate limit or a transient error. */
export const MAX_CAPTURE_VISIBLE_TAB_RETRIES = 3;

/** Time to let a page settle (lazy content, sticky headers) after a native-mode scroll. */
export const NATIVE_SCROLL_SETTLE_MS = 180;

/** Wait after injecting the scrollbar-hiding style so layout reflows before measuring. */
export const NATIVE_SCROLLBAR_HIDE_SETTLE_MS = 120;

/**
 * Fraction of a tile's height advanced per scroll step when stitching a full page.
 * Less than 1 so consecutive tiles overlap and no seam is lost to rounding.
 */
export const STITCH_SCROLL_STEP_RATIO = 0.9;

/**
 * Fraction of the window height scrolled by the content-script scroll helpers, leaving
 * overlap so the reader keeps context between steps.
 */
export const CONTENT_SCROLL_VIEWPORT_RATIO = 0.8;

/**
 * Default tile height of a sequential full-page capture, as a multiple of the viewport
 * height (the debugger path can render taller than the window).
 */
export const DEFAULT_CAPTURE_HEIGHT_MULTIPLIER = 2;

/**
 * Short settle wait after a breakpoint screenshot changes the device scale and before
 * it captures. The user's delay is applied once, earlier, and is not repeated here.
 */
export const BREAKPOINT_RESCALE_SETTLE_MS = 150;
