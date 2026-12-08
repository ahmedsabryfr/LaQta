import { describe, expect, it } from 'vitest';
import * as limits from '@/shared/canvasLimits';
import * as timing from '@/shared/captureTiming';

describe('canvasLimits', () => {
  it('keeps the values the capture pipeline relied on before centralisation', () => {
    expect(limits.MAX_CANVAS_SIDE).toBe(16_384);
    expect(limits.MAX_CANVAS_AREA).toBe(268_000_000);
    expect(limits.MAX_FRAME_CANVAS_PIXELS).toBe(40_000_000);
    expect(limits.MAX_COMPOSED_IMAGE_PIXELS).toBe(40_000_000);
    expect(limits.MAX_CROP_SNAPSHOT_PIXELS).toBe(40_000_000);
    expect(limits.MAX_COMPOSED_IMAGE_DIMENSION).toBe(32_767);
    expect(limits.MAX_STITCH_OUTPUT_DIMENSION).toBe(32_000);
    expect(limits.MAX_STITCH_OUTPUT_PIXELS).toBe(220_000_000);
    expect(limits.MAX_NATIVE_STITCH_HEIGHT).toBe(30_000);
    expect(limits.MAX_NATIVE_STITCH_PIXELS).toBe(80_000_000);
    expect(limits.MAX_CAPTURE_PAGE_HEIGHT).toBe(200_000);
    expect(limits.MIN_ADAPTIVE_FULL_PAGE_SCALE).toBe(0.1);
    expect(limits.MAX_ADAPTIVE_FULL_PAGE_OUTPUT_WIDTH).toBe(10_080);
    expect(limits.MAX_ADAPTIVE_FULL_PAGE_OUTPUT_HEIGHT).toBe(30_000);
    expect(limits.TARGET_ADAPTIVE_FULL_PAGE_PIXELS).toBe(160_000_000);
  });
});

describe('captureTiming', () => {
  it('keeps the documented timing and step ratios', () => {
    expect(timing.MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS).toBe(550);
    expect(timing.MAX_CAPTURE_VISIBLE_TAB_RETRIES).toBe(3);
    expect(timing.NATIVE_SCROLL_SETTLE_MS).toBe(180);
    expect(timing.STITCH_SCROLL_STEP_RATIO).toBe(0.9);
    expect(timing.CONTENT_SCROLL_VIEWPORT_RATIO).toBe(0.8);
    expect(timing.DEFAULT_CAPTURE_HEIGHT_MULTIPLIER).toBe(2);
    expect(timing.BREAKPOINT_RESCALE_SETTLE_MS).toBe(150);
  });
});
