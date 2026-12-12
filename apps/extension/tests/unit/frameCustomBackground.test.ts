import { describe, expect, it } from 'vitest';
import { computeFrameRenderLayout } from '@/shared/frameRenderer';
import { BACKGROUND_PRESET_TOKENS, frameBackgroundCss } from '@/shared/frameTokens';
import { rgbToHsl } from '@/shared/frame/color';
import {
  customBackgroundTokens,
  resolveFrameBackgroundTokens,
} from '@/shared/frame/customBackground';
import { parseHexColor } from '@/shared/frame/gradient';
import { DEFAULT_FRAME_EXPORT_SETTINGS, type FrameExportSettings } from '@/types/settings';

const settings = (patch: Partial<FrameExportSettings> = {}): FrameExportSettings => ({
  ...DEFAULT_FRAME_EXPORT_SETTINGS,
  ...patch,
});

describe('customBackgroundTokens', () => {
  it('is deterministic for a seed', () => {
    const a = customBackgroundTokens({ colors: ['#ff0000', '#0000ff'], seed: 42 });
    const b = customBackgroundTokens({ colors: ['#ff0000', '#0000ff'], seed: 42 });
    expect(a).toEqual(b);
  });

  it('shuffling (a new seed) moves the blobs but keeps the colours', () => {
    const colors = ['#ffb38a', '#ff7eb6', '#7aa7ff', '#8ee3c8'];
    const a = customBackgroundTokens({ colors, seed: 1 });
    const b = customBackgroundTokens({ colors, seed: 2 });
    expect(a.mesh!.map((p) => [p.x, p.y])).not.toEqual(b.mesh!.map((p) => [p.x, p.y]));
    expect(new Set(a.mesh!.map((p) => p.color))).toEqual(new Set(colors));
    expect(new Set(b.mesh!.map((p) => p.color))).toEqual(new Set(colors));
  });

  it.each([
    [2, 4],
    [3, 5],
    [4, 4],
  ])('uses every one of %i stops across %i mesh points', (n, points) => {
    const colors = ['#112233', '#445566', '#778899', '#aabbcc'].slice(0, n);
    const t = customBackgroundTokens({ colors, seed: 9 });
    expect(t.backgroundMode).toBe('mesh');
    expect(t.mesh).toHaveLength(points);
    expect(new Set(t.mesh!.map((p) => p.color))).toEqual(new Set(colors));
    for (const p of t.mesh!) {
      expect(p.x).toBeGreaterThanOrEqual(-0.15);
      expect(p.x).toBeLessThanOrEqual(1.15);
    }
    expect(t.meshSpread).toBeGreaterThanOrEqual(0.26);
    expect(t.meshSpread).toBeLessThanOrEqual(0.38);
  });

  it('turns one stop into a soft solid with a gentle glow', () => {
    const t = customBackgroundTokens({ colors: ['#3366cc'], seed: 5 });
    const [h0, s0, l0] = rgbToHsl(parseHexColor('#3366cc')!);
    expect(t.mesh!.length).toBeGreaterThanOrEqual(3);
    expect(new Set(t.mesh!.map((p) => p.color)).size).toBeGreaterThan(1);
    for (const p of t.mesh!) {
      const [h, s, l] = rgbToHsl(parseHexColor(p.color)!);
      expect(Math.abs(h - h0)).toBeLessThan(0.01);
      expect(Math.abs(s - s0)).toBeLessThan(0.02);
      expect(Math.abs(l - l0)).toBeLessThanOrEqual(0.061);
    }
  });

  it('reads light or dark from the colours and sets the shadow like the presets', () => {
    const light = customBackgroundTokens({ colors: ['#fde7d6', '#e6e0ff'], seed: 1 });
    const dark = customBackgroundTokens({ colors: ['#0b1026', '#3a0b2e'], seed: 1 });
    expect(light.tone).toBe('light');
    expect(dark.tone).toBe('dark');
    expect(light.ambientAlpha).toBeLessThan(dark.ambientAlpha);
    const tintLight = rgbToHsl(parseHexColor(light.shadowTint)!)[2];
    expect(tintLight).toBeLessThan(0.25);
  });

  it('falls back to the default colours when given something invalid', () => {
    const t = customBackgroundTokens({ colors: ['nope'], seed: 1 });
    expect(t.mesh!.map((p) => p.color)).toContain('#ffb38a');
  });

  it('gives a CSS swatch that carries the colours', () => {
    const css = frameBackgroundCss(customBackgroundTokens({ colors: ['#123456'], seed: 1 }));
    expect(css).toContain('#123456');
    expect(css).toContain('radial-gradient');
  });
});

describe('custom background in the frame layout', () => {
  it('resolves presets and custom', () => {
    expect(
      resolveFrameBackgroundTokens('mist', DEFAULT_FRAME_EXPORT_SETTINGS.customBackground)
    ).toBe(BACKGROUND_PRESET_TOKENS.mist);
    expect(resolveFrameBackgroundTokens('custom', { colors: ['#00ff00'], seed: 1 }).label).toBe(
      'Custom'
    );
  });

  it('builds the backdrop from the custom stops and tints the window from them', () => {
    const custom = { colors: ['#1d4ed8', '#0ea5e9'], seed: 11 };
    const layout = computeFrameRenderLayout(
      1000,
      600,
      settings({ backgroundPreset: 'custom', customBackground: custom }),
      { pixelDensity: 1 }
    );
    expect(layout.background).toEqual(customBackgroundTokens(custom));
    const [hue, sat] = rgbToHsl(parseHexColor(layout.palette.surface)!);
    expect(sat).toBeGreaterThan(0);
    // blue family (around 0.55-0.65 of the hue circle)
    expect(hue).toBeGreaterThan(0.5);
    expect(hue).toBeLessThan(0.7);
  });

  it('keeps the 2x export at exactly twice the 1x one', () => {
    const frame = settings({
      backgroundPreset: 'custom',
      customBackground: { colors: ['#ffff00', '#777777', '#000000'], seed: 77 },
    });
    const one = computeFrameRenderLayout(1000, 600, frame, { pixelDensity: 1 });
    const two = computeFrameRenderLayout(2000, 1200, frame, { pixelDensity: 2 });
    expect(two.canvasWidth).toBe(one.canvasWidth * 2);
    expect(two.canvasHeight).toBe(one.canvasHeight * 2);
    expect(two.background).toEqual(one.background);
  });

  it('ignores the stored custom colours while a preset is selected', () => {
    const layout = computeFrameRenderLayout(
      1000,
      600,
      settings({ backgroundPreset: 'sage', customBackground: { colors: ['#ff0000'], seed: 1 } }),
      { pixelDensity: 1 }
    );
    expect(layout.background).toBe(BACKGROUND_PRESET_TOKENS.sage);
  });
});
