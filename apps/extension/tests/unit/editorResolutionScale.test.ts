import { describe, expect, it } from 'vitest';
import {
  RESOLUTION_SCALE_MAX,
  deriveResolutionScale,
  getCaptureDensity,
  toControlSize,
  toStoredSize,
} from '@/pages/editor/utils/resolutionScale';

describe('deriveResolutionScale', () => {
  it('uses the capture density when the capture recorded it', () => {
    expect(deriveResolutionScale({ pixelDensity: 1, imageWidth: 1440 })).toBe(1);
    expect(deriveResolutionScale({ pixelDensity: 2, imageWidth: 2880 })).toBe(2);
    expect(deriveResolutionScale({ pixelDensity: 2.5, imageWidth: 3600 })).toBe(2.5);
  });

  it('ignores height: a tall 1440-wide capture is 1x', () => {
    expect(deriveResolutionScale({ pixelDensity: 1, imageWidth: 1440 })).toBe(1);
    expect(deriveResolutionScale({ imageWidth: 1440 })).toBe(1);
  });

  it('derives the scale from width alone for pasted and opened images', () => {
    expect(deriveResolutionScale({ imageWidth: 2880 })).toBe(2);
    expect(deriveResolutionScale({ imageWidth: 2160 })).toBe(1.5);
  });

  it('clamps to a sane range', () => {
    expect(deriveResolutionScale({ imageWidth: 400 })).toBe(1);
    expect(deriveResolutionScale({ imageWidth: 100_000 })).toBe(RESOLUTION_SCALE_MAX);
    expect(deriveResolutionScale({ pixelDensity: 0.5, imageWidth: 720 })).toBe(1);
    expect(deriveResolutionScale({ pixelDensity: 40, imageWidth: 720 })).toBe(RESOLUTION_SCALE_MAX);
  });

  it('falls back safely on missing or invalid input', () => {
    expect(deriveResolutionScale({ imageWidth: 0 })).toBe(1);
    expect(deriveResolutionScale({ pixelDensity: Number.NaN, imageWidth: 2880 })).toBe(2);
    expect(deriveResolutionScale({ pixelDensity: 0, imageWidth: 2880 })).toBe(2);
  });
});

describe('getCaptureDensity', () => {
  it('reads the density of a capture payload', () => {
    expect(getCaptureDensity({ mime: 'image/png', pixelDensity: 2 })).toBe(2);
  });

  it('ignores the density of an arranged composition and of missing payloads', () => {
    expect(
      getCaptureDensity({
        mime: 'image/png',
        pixelDensity: 1,
        composition: { itemCount: 2, layout: 'grid-2', numberingEnabled: true },
      })
    ).toBeUndefined();
    expect(getCaptureDensity(null)).toBeUndefined();
  });
});

describe('size control conversion', () => {
  it('stores slider values scaled and shows stored sizes unscaled', () => {
    expect(toStoredSize(5, 2)).toBe(10);
    expect(toControlSize(10, 2)).toBe(5);
    expect(toControlSize(toStoredSize(4, 2.5), 2.5)).toBe(4);
  });

  it('moving a slider up never makes a 2x shape thinner', () => {
    const stored = toStoredSize(4, 2);
    const shown = toControlSize(stored, 2);
    expect(toStoredSize(shown + 1, 2)).toBeGreaterThan(stored);
  });

  it('never shows less than 1 and survives a zero scale', () => {
    expect(toControlSize(0.2, 2)).toBe(1);
    expect(toStoredSize(3, 0)).toBe(3);
    expect(toControlSize(3, 0)).toBe(3);
  });
});
