import { describe, expect, it } from 'vitest';
import { computeFrameDownScale, computeFrameRenderLayout } from '@/shared/frameRenderer';
import { MAX_CANVAS_SIDE, MAX_FRAME_CANVAS_PIXELS } from '@/shared/canvasLimits';
import { DEFAULT_FRAME_EXPORT_SETTINGS } from '@/types/settings';

describe('computeFrameDownScale', () => {
  it('returns 1 when the canvas already fits', () => {
    expect(computeFrameDownScale(1000, 2000, 40_000_000, 16_384)).toBe(1);
  });

  it('shrinks to the pixel budget', () => {
    expect(computeFrameDownScale(10_000, 10_000, 40_000_000)).toBeCloseTo(Math.sqrt(0.4), 10);
  });

  it('shrinks to the per-side limit when that is stricter than the pixel budget', () => {
    // 1000 x 30000 is 30 MP (within 40 MP) but 30000 px tall.
    expect(computeFrameDownScale(1000, 30_000, 40_000_000, 16_384)).toBeCloseTo(
      16_384 / 30_000,
      10
    );
  });

  it('ignores the side limit when none is given', () => {
    expect(computeFrameDownScale(1000, 30_000, 40_000_000)).toBe(1);
  });
});

describe('computeFrameRenderLayout with a side limit', () => {
  it('fits a long framed capture (3540 x 30000) inside the canvas limits', () => {
    const layout = computeFrameRenderLayout(
      3540,
      30_000,
      DEFAULT_FRAME_EXPORT_SETTINGS,
      undefined,
      MAX_FRAME_CANVAS_PIXELS,
      MAX_CANVAS_SIDE
    );
    expect(layout.downScale).toBeLessThan(1);
    expect(layout.canvasWidth).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(layout.canvasHeight).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(layout.canvasWidth * layout.canvasHeight).toBeLessThanOrEqual(
      MAX_FRAME_CANVAS_PIXELS * 1.001
    );
  });

  it('keeps the editor behavior (no side limit) unchanged by default', () => {
    const layout = computeFrameRenderLayout(1000, 30_000, DEFAULT_FRAME_EXPORT_SETTINGS);
    expect(layout.canvasHeight).toBeGreaterThan(MAX_CANVAS_SIDE);
  });
});
