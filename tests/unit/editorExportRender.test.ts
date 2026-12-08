import { describe, expect, it } from 'vitest';
import { planExportRender } from '@/pages/editor/utils/exportRender';
import { MAX_CANVAS_SIDE } from '@/shared/canvasLimits';

// Konva sizes its render canvas as clip * pixelRatio and the canvas truncates to an integer.
const konvaCanvasSize = (clip: number, pixelRatio: number) => Math.trunc(clip * pixelRatio);

describe('planExportRender', () => {
  const displayScales = [0.123, 0.25, 0.3333333, 0.5, 0.61803, 0.7, 0.9999, 1, 1.37, 2.5, 3];

  it.each([
    [1440, 900],
    [2880, 1800],
    [1440, 10000],
    [1, 1],
    [1919, 1079],
  ])('renders %ix%i at exactly the image size for every display scale', (width, height) => {
    for (const displayScale of displayScales) {
      const plan = planExportRender(width, height, displayScale);
      expect(plan.width).toBe(width);
      expect(plan.height).toBe(height);
      expect(plan.downscaled).toBe(false);
      expect(konvaCanvasSize(plan.stageClipWidth, plan.pixelRatio)).toBe(width);
      expect(konvaCanvasSize(plan.stageClipHeight, plan.pixelRatio)).toBe(height);
    }
  });

  it('maps one image pixel to one output pixel', () => {
    const plan = planExportRender(1440, 900, 0.61803);
    // A shape at image x=100 sits at stage x=100*displayScale and lands back on x=100.
    expect(100 * 0.61803 * plan.pixelRatio).toBeCloseTo(100, 9);
  });

  it('shrinks to browser limits and keeps the annotation layer on the same grid', () => {
    const plan = planExportRender(MAX_CANVAS_SIDE * 2, 1000, 0.1);
    expect(plan.downscaled).toBe(true);
    expect(plan.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(konvaCanvasSize(plan.stageClipWidth, plan.pixelRatio)).toBe(plan.width);
    expect(konvaCanvasSize(plan.stageClipHeight, plan.pixelRatio)).toBe(plan.height);
  });

  it('falls back to a 1x display scale for invalid input', () => {
    expect(planExportRender(100, 50, 0).pixelRatio).toBe(1);
    expect(planExportRender(100, 50, Number.NaN).pixelRatio).toBe(1);
  });
});
