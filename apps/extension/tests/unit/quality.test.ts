import { describe, expect, it, vi } from 'vitest';
import { installChromeMock } from '../helpers/chromeMock';
import { getFramedImageExportOptions } from '@/shared/frameTokens';
import { normalizeSettings } from '@/shared/settings/schema';
import { readConfiguredImageQuality } from '@/shared/settings/imageQuality';
import {
  DEFAULT_IMAGE_QUALITY,
  QUALITY_PRESET_TABLE,
  formatPresetScaleLabel,
  getQualityPresetDefinition,
  normalizeQualityPreset,
  resolveAdaptiveFullPageScale,
  resolveBreakpointScale,
  resolveQualityPreset,
  resolveViewportScale,
} from '@/shared/quality';
import { computeOutputDimsAndScale } from '@/background/capture/output';

// Viewport and breakpoint scales are 2.5 / 4 / 7 (super matches the full-page scale of 7).
describe('quality preset table', () => {
  it('holds the effective scales for every preset', () => {
    expect(QUALITY_PRESET_TABLE.standard).toEqual({
      viewportScale: 2.5,
      fullPageScale: 2,
      breakpointScale: 2.5,
      imageQuality: 95,
    });
    expect(QUALITY_PRESET_TABLE.good).toEqual({
      viewportScale: 4,
      fullPageScale: 3,
      breakpointScale: 4,
      imageQuality: 95,
    });
    expect(QUALITY_PRESET_TABLE.super).toEqual({
      viewportScale: 7,
      fullPageScale: 7,
      breakpointScale: 7,
      imageQuality: 95,
    });
  });

  it('treats the legacy 4k value as super and unknown values as good', () => {
    expect(normalizeQualityPreset('4k')).toBe('super');
    expect(getQualityPresetDefinition('4k')).toBe(QUALITY_PRESET_TABLE.super);
    expect(normalizeQualityPreset(undefined)).toBe('good');
    expect(normalizeQualityPreset('bogus' as never)).toBe('good');
  });

  it('resolves a preset name and its image quality', () => {
    expect(resolveQualityPreset('standard')).toEqual({
      qualityPreset: 'standard',
      imageQuality: 95,
    });
    expect(resolveQualityPreset('good')).toEqual({ qualityPreset: 'good', imageQuality: 95 });
    expect(resolveQualityPreset('super')).toEqual({ qualityPreset: 'super', imageQuality: 95 });
    expect(resolveQualityPreset('4k')).toEqual({ qualityPreset: 'super', imageQuality: 95 });
    expect(resolveQualityPreset()).toEqual({ qualityPreset: 'good', imageQuality: 95 });
  });

  it('resolves viewport and breakpoint scales by preset name, defaulting to good', () => {
    const names = ['standard', 'good', 'super'] as const;
    expect(names.map(resolveViewportScale)).toEqual([2.5, 4, 7]);
    expect(names.map(resolveBreakpointScale)).toEqual([2.5, 4, 7]);
    expect(resolveViewportScale('4k')).toBe(7);
    expect(resolveViewportScale(undefined)).toBe(4);
    expect(resolveBreakpointScale(undefined)).toBe(4);
    expect(resolveViewportScale('bogus' as never)).toBe(4);
  });

  it('feeds the output computation for viewport and breakpoint captures', () => {
    expect(computeOutputDimsAndScale(1000, 800, { qualityPreset: 'super' }).scale).toBe(7);
    expect(
      computeOutputDimsAndScale(1000, 800, { qualityPreset: 'super' }, 'breakpoint').scale
    ).toBe(7);
    expect(
      computeOutputDimsAndScale(1000, 800, { qualityPreset: 'standard' }, 'breakpoint').scale
    ).toBe(2.5);
  });

  it('lets Max full page reach 7x on a 1440 px window', () => {
    const result = resolveAdaptiveFullPageScale({
      viewportWidth: 1440,
      totalHeight: 2000,
      preferredScale: 7,
    });
    expect(result.scale).toBe(7);
    expect(result.outputWidth).toBe(10_080);
  });
});

describe('formatPresetScaleLabel', () => {
  it('shows one number when viewport and full-page scales match', () => {
    expect(formatPresetScaleLabel(QUALITY_PRESET_TABLE.super)).toBe('7x');
  });

  it('adds the full-page scale when it differs, without trailing zeros', () => {
    expect(formatPresetScaleLabel(QUALITY_PRESET_TABLE.good)).toBe('4x · full page 3x');
    expect(formatPresetScaleLabel(QUALITY_PRESET_TABLE.standard)).toBe('2.5x · full page 2x');
  });
});

describe('default image quality', () => {
  it('is 95 for every preset, so JPEG and WebP captures use it', () => {
    expect(DEFAULT_IMAGE_QUALITY).toBe(95);
    for (const preset of Object.values(QUALITY_PRESET_TABLE)) {
      expect(preset.imageQuality).toBe(95);
    }
  });

  it('is derived from the preset, never from stored settings, so an old stored 100 cannot pin it', () => {
    // Settings have no imageQuality field: a stored `imageQuality: 100` is not read back.
    const stored = normalizeSettings({ qualityPreset: 'super', imageQuality: 100 } as never);
    expect(resolveQualityPreset(stored.qualityPreset).imageQuality).toBe(95);
  });
});

describe('framed export quality', () => {
  it('uses the configured quality as a 0-1 canvas value for JPEG and WebP', () => {
    expect(getFramedImageExportOptions('image/jpeg', 95)).toEqual({
      mime: 'image/jpeg',
      quality: 0.95,
    });
    expect(getFramedImageExportOptions('image/webp', 80)).toEqual({
      mime: 'image/webp',
      quality: 0.8,
    });
  });

  it('defaults to the preset default (not the old hard-coded 0.9)', () => {
    expect(getFramedImageExportOptions('image/jpeg').quality).toBe(0.95);
    expect(getFramedImageExportOptions('image/webp').quality).toBe(0.95);
  });

  it('clamps out-of-range and non-finite values', () => {
    expect(getFramedImageExportOptions('image/jpeg', 250).quality).toBe(1);
    expect(getFramedImageExportOptions('image/jpeg', -5).quality).toBe(0);
    expect(getFramedImageExportOptions('image/jpeg', Number.NaN).quality).toBe(0.95);
  });

  it('leaves PNG lossless with no quality', () => {
    expect(getFramedImageExportOptions('image/png', 50)).toEqual({ mime: 'image/png' });
    expect(getFramedImageExportOptions('image/gif')).toEqual({ mime: 'image/png' });
  });

  it('reads the quality of the stored preset, falling back to the default when storage fails', async () => {
    const chromeMock = installChromeMock();
    await expect(readConfiguredImageQuality()).resolves.toBe(95);
    chromeMock.storage.local.get.mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(readConfiguredImageQuality()).resolves.toBe(95);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
