import { describe, expect, it } from 'vitest';
import {
  HIGH_QUALITY_FULL_PAGE_SCALE,
  MAX_CAPTURE_PAGE_HEIGHT,
  STANDARD_FULL_PAGE_SCALE,
  SUPER_QUALITY_FULL_PAGE_SCALE,
  resolveActualFullPageScale,
  resolveAdaptiveFullPageScale,
  resolveStandardFullPageScale,
} from '@/shared/quality';
import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE } from '@/shared/canvasLimits';
import { clampScaleToOutputLimits, computeOutputDimsAndScale } from '@/background/capture/output';
import { readPageHeight, readPageMetric } from '@/background/pageMetrics';
import { ExtensionError } from '@/errors/laqtaErrors';

describe('fullPageScale constants', () => {
  it('keeps the documented scale ladder and height ceiling', () => {
    expect(STANDARD_FULL_PAGE_SCALE).toBe(2);
    expect(HIGH_QUALITY_FULL_PAGE_SCALE).toBe(3);
    expect(SUPER_QUALITY_FULL_PAGE_SCALE).toBe(7);
    expect(MAX_CAPTURE_PAGE_HEIGHT).toBe(200_000);
    expect(resolveStandardFullPageScale()).toBe(STANDARD_FULL_PAGE_SCALE);
  });
});

describe('resolveActualFullPageScale', () => {
  it('prefers a finite explicit fullPageScale, floored at 1', () => {
    expect(resolveActualFullPageScale({ fullPageScale: 4 })).toBe(4);
    expect(resolveActualFullPageScale({ fullPageScale: 0.2 })).toBe(1);
  });

  it('falls back to the quality ladder', () => {
    expect(resolveActualFullPageScale()).toBe(3);
    expect(resolveActualFullPageScale({ qualityPreset: 'standard' })).toBe(2);
    expect(resolveActualFullPageScale({ qualityPreset: 'super' })).toBe(7);
    expect(resolveActualFullPageScale({ fullPageScale: Number.NaN, qualityPreset: 'good' })).toBe(
      3
    );
  });
});

describe('resolveAdaptiveFullPageScale', () => {
  it('keeps the preferred scale for ordinary pages', () => {
    const result = resolveAdaptiveFullPageScale({
      viewportWidth: 1280,
      totalHeight: 4000,
      preferredScale: 2,
    });
    expect(result.scale).toBe(2);
    expect(result.wasAdjusted).toBe(false);
    expect(result.outputWidth).toBe(2560);
    expect(result.outputHeight).toBe(8000);
  });

  it('defaults to the standard scale when none is preferred', () => {
    expect(resolveAdaptiveFullPageScale({ viewportWidth: 800, totalHeight: 800 }).scale).toBe(2);
  });

  it('lowers the scale so very tall pages stay within the output limits', () => {
    const result = resolveAdaptiveFullPageScale({
      viewportWidth: 1280,
      totalHeight: 60_000,
      preferredScale: 5,
    });
    expect(result.wasAdjusted).toBe(true);
    expect(result.scale).toBeLessThan(5);
    expect(result.outputHeight).toBeLessThanOrEqual(30_000);
    expect(result.outputWidth).toBeLessThanOrEqual(10_080);
    expect(result.outputWidth * result.outputHeight).toBeLessThanOrEqual(160_000_000 * 1.001);
  });

  it('never drops below the minimum adaptive scale', () => {
    const result = resolveAdaptiveFullPageScale({
      viewportWidth: 1280,
      totalHeight: 5_000_000,
      preferredScale: 2,
    });
    expect(result.scale).toBeGreaterThanOrEqual(0.1);
  });

  it('sanitizes degenerate input', () => {
    const result = resolveAdaptiveFullPageScale({ viewportWidth: 0, totalHeight: -5 });
    expect(result.outputWidth).toBeGreaterThanOrEqual(1);
    expect(result.outputHeight).toBeGreaterThanOrEqual(1);
    expect(Number.isFinite(result.scale)).toBe(true);
  });
});

describe('clampScaleToOutputLimits', () => {
  it('returns the requested scale when it fits', () => {
    expect(clampScaleToOutputLimits(1000, 1000, 2)).toBe(2);
  });

  it('limits by the per-dimension ceiling', () => {
    const scale = clampScaleToOutputLimits(1000, 20_000, 3);
    expect(scale).toBeCloseTo(MAX_CANVAS_SIDE / 20_000, 10);
    expect(scale).toBeLessThan(1);
  });

  it('limits by the total pixel ceiling', () => {
    const w = 10_000;
    const h = 10_000;
    const scale = clampScaleToOutputLimits(w, h, 5);
    expect(w * scale * (h * scale)).toBeLessThanOrEqual(MAX_CANVAS_AREA * 1.0001);
  });

  it('treats zero or negative sizes as one pixel', () => {
    expect(clampScaleToOutputLimits(0, -3, 2)).toBe(2);
  });
});

describe('computeOutputDimsAndScale', () => {
  it('floors dimensions and uses the preset viewport scale', () => {
    expect(computeOutputDimsAndScale(1000.9, 500.2, { qualityPreset: 'standard' })).toEqual({
      outW: 1000,
      outH: 500,
      scale: 2.5,
    });
  });

  it('uses the default (good, 4x) preset when none is given', () => {
    expect(computeOutputDimsAndScale(800, 600).scale).toBe(4);
    expect(computeOutputDimsAndScale(800, 600, { qualityPreset: 'bogus' as never }).scale).toBe(4);
  });

  it('respects hard output limits for huge areas', () => {
    const { scale, outH } = computeOutputDimsAndScale(1000, 40_000, { qualityPreset: 'good' });
    expect(scale * outH).toBeLessThanOrEqual(MAX_CANVAS_SIDE + 1e-6);
  });
});

describe('page metric validation', () => {
  it('accepts positive finite numbers and numeric strings', () => {
    expect(readPageMetric(1280, 'width')).toBe(1280);
    expect(readPageMetric('900', 'height')).toBe(900);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 'abc', undefined, {}])(
    'rejects %s',
    (value) => {
      expect(() => readPageMetric(value, 'width')).toThrow(ExtensionError);
    }
  );

  it('reports the metric label in the technical message', () => {
    try {
      readPageMetric(-4, 'viewportWidth');
      expect.unreachable();
    } catch (error) {
      expect((error as ExtensionError).message).toBeTruthy();
      expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).toContain('viewportWidth');
    }
  });

  it('caps page height at the maximum', () => {
    expect(readPageHeight(5000)).toBe(5000);
    expect(readPageHeight(MAX_CAPTURE_PAGE_HEIGHT * 3)).toBe(MAX_CAPTURE_PAGE_HEIGHT);
    expect(() => readPageHeight(0)).toThrow(ExtensionError);
  });
});
