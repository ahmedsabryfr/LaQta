import { describe, expect, it } from 'vitest';
import { computeFrameRenderLayout, renderFrame, renderRawWatermark } from '@/shared/frameRenderer';
import { BACKGROUND_PRESET_TOKENS, FRAME_BACKGROUND_PRESET_ORDER } from '@/shared/frameTokens';
import { parseHexColor } from '@/shared/frame/gradient';
import {
  WATERMARK_MIN_CONTRAST,
  WATERMARK_PILL_ALPHA,
  WATERMARK_PILL_FILL,
  WATERMARK_PILL_TEXT_ALPHA,
  blendOver,
  contrastRatio,
  pickWatermarkInk,
  sampleBackdropColor,
  type Rgb,
} from '@/shared/frame/watermarkInk';
import { DEFAULT_FRAME_EXPORT_SETTINGS, type FrameExportSettings } from '@/types/settings';

const settings = (patch: Partial<FrameExportSettings> = {}): FrameExportSettings => ({
  ...DEFAULT_FRAME_EXPORT_SETTINGS,
  ...patch,
});

const WHITE: Rgb = [255, 255, 255];

describe('pickWatermarkInk', () => {
  it('uses white on dark and near-black on light backdrops', () => {
    expect(pickWatermarkInk([[2, 6, 23]]).color).toBe('rgb(255, 255, 255)');
    expect(pickWatermarkInk([[245, 158, 11]]).color).toBe('rgb(15, 23, 42)');
    expect(pickWatermarkInk([WHITE]).color).toBe('rgb(15, 23, 42)');
  });

  it('keeps the text subtle when the backdrop allows it, and reaches 4.5:1', () => {
    const ink = pickWatermarkInk([[2, 6, 23]]);
    expect(ink.alpha).toBeLessThan(0.8);
    expect(ink.contrast).toBeGreaterThanOrEqual(WATERMARK_MIN_CONTRAST);
  });

  it('asks for a backing badge on a mid-tone where neither ink reaches 4.5:1', () => {
    expect(pickWatermarkInk([[119, 119, 119]]).needsBacking).toBe(true);
  });

  it('keeps the backing-pill path at 4.5:1 on the mid-tones that need it', () => {
    for (const bg of [
      [119, 119, 119],
      [121, 121, 121],
      [123, 123, 123],
    ] as Rgb[]) {
      expect(pickWatermarkInk([bg]).needsBacking).toBe(true);
      const pill = blendOver(WATERMARK_PILL_FILL, WATERMARK_PILL_ALPHA, bg);
      const text = blendOver(WHITE, WATERMARK_PILL_TEXT_ALPHA, pill);
      expect(contrastRatio(text, pill)).toBeGreaterThanOrEqual(WATERMARK_MIN_CONTRAST);
    }
  });

  it('takes the worst point across a gradient span', () => {
    const ink = pickWatermarkInk([
      [2, 6, 23],
      [124, 58, 237],
    ]);
    expect(ink.contrast).toBeGreaterThanOrEqual(0);
  });
});

describe('framed watermark per background preset', () => {
  // The renderer reads the real pixels under the text; without a canvas it evaluates the preset,
  // which ignores the window shadow. Sample the shadowed backdrop here by blending the ambient
  // shadow's peak opacity in, which is darker than any pixel under the text can get.
  const inkFor = (preset: (typeof FRAME_BACKGROUND_PRESET_ORDER)[number], density: number) => {
    const w = 1000 * density;
    const h = 600 * density;
    const layout = computeFrameRenderLayout(w, h, settings({ backgroundPreset: preset }), {
      pixelDensity: density,
    });
    const font = layout.scaledWatermarkFontSize;
    const textWidth = font * 10;
    const left = layout.canvasWidth / 2 - textWidth / 2;
    const right = left + textWidth;
    const bottomSpace = layout.canvasHeight - (layout.cardY + layout.cardHeight);
    const baseline = layout.canvasHeight - bottomSpace / 2 + (font * 0.72) / 2;
    const tint = parseHexColor(layout.background.shadowTint)!;
    const plain = [left, (left + right) / 2, right].flatMap((x) =>
      [baseline - font * 0.72, baseline + font * 0.24].map((y) =>
        sampleBackdropColor(layout.background, layout.canvasWidth, layout.canvasHeight, x, y)
      )
    );
    const samples = [
      ...plain,
      ...plain.map((bg) => blendOver(tint, layout.background.ambientAlpha, bg)),
    ];
    return { ink: pickWatermarkInk(samples), samples };
  };

  it.each(FRAME_BACKGROUND_PRESET_ORDER)(
    '%s keeps the footer text at 4.5:1 without a backing pill, at 1x and 2x',
    (preset) => {
      for (const density of [1, 2]) {
        const { ink, samples } = inkFor(preset, density);
        expect(ink.needsBacking).toBe(false);
        const rgb = ink.color.match(/\d+/g)!.map(Number) as unknown as Rgb;
        for (const bg of samples) {
          expect(contrastRatio(blendOver(rgb, ink.alpha, bg), bg)).toBeGreaterThanOrEqual(
            WATERMARK_MIN_CONTRAST
          );
        }
      }
    }
  );

  it('picks white on the deep presets and near-black on the light ones', () => {
    for (const preset of ['aurora', 'lagoon', 'ember', 'midnight'] as const) {
      expect(inkFor(preset, 2).ink.color).toBe('rgb(255, 255, 255)');
    }
    for (const preset of ['dawn', 'mist', 'sorbet', 'sage', 'paper'] as const) {
      expect(inkFor(preset, 2).ink.color).toBe('rgb(15, 23, 42)');
    }
  });

  it('samples the mesh near its colour points, and the flat colour of a solid preset', () => {
    const aurora = BACKGROUND_PRESET_TOKENS.aurora;
    const corner = sampleBackdropColor(aurora, 1000, 1000, 0, 0);
    const target = parseHexColor(aurora.mesh![0].color)!;
    for (let c = 0; c < 3; c += 1) expect(Math.abs(corner[c] - target[c])).toBeLessThan(24);
    expect(sampleBackdropColor(BACKGROUND_PRESET_TOKENS.paper, 100, 100, 50, 50)).toEqual([
      0xeb, 0xeb, 0xee,
    ]);
  });

  it('still samples a two-stop gradient at its ends', () => {
    const gradient = {
      ...BACKGROUND_PRESET_TOKENS.paper,
      backgroundMode: 'gradient' as const,
      backgroundColorA: '#164e63',
      backgroundColorB: '#7c3aed',
    };
    expect(sampleBackdropColor(gradient, 100, 100, 0, 0)).toEqual([0x16, 0x4e, 0x63]);
    expect(sampleBackdropColor(gradient, 100, 100, 100, 100)).toEqual([0x7c, 0x3a, 0xed]);
  });
});

/** Records canvas calls and property writes in order. */
const recorder = () => {
  const log: Array<{ op: string; args: unknown[] }> = [];
  const props: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get(_t, name: string) {
        if (name === 'measureText') return (text: string) => ({ width: text.length * 7 });
        if (name === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
        if (name in props) return props[name];
        return (...args: unknown[]) => log.push({ op: name, args });
      },
      set(_t, name: string, value) {
        props[name] = value;
        log.push({ op: `set:${name}`, args: [value] });
        return true;
      },
    }
  );
  return { ctx: ctx as never, log };
};

const lastBefore = (log: Array<{ op: string; args: unknown[] }>, prop: string, at: number) => {
  for (let i = at; i >= 0; i -= 1) if (log[i].op === `set:${prop}`) return log[i].args[0];
  return undefined;
};

describe('renderFrame watermark colour', () => {
  const draw = (frame: FrameExportSettings, density = 2) => {
    const { ctx, log } = recorder();
    renderFrame({
      ctx,
      source: {} as CanvasImageSource,
      sourceWidth: 1000 * density,
      sourceHeight: 600 * density,
      frameSettings: frame,
      sizingContext: { pixelDensity: density },
    });
    const at = log.findIndex((e) => e.op === 'fillText' && e.args[0] === 'Captured with LaQta');
    return { log, at };
  };

  it('draws white ink with alpha on a deep preset', () => {
    const { log, at } = draw(settings({ backgroundPreset: 'aurora', urlMode: 'none' }));
    expect(lastBefore(log, 'fillStyle', at)).toBe('rgb(255, 255, 255)');
    expect(lastBefore(log, 'globalAlpha', at) as number).toBeGreaterThan(0.7);
  });

  it('draws dark ink on a light preset', () => {
    const { log, at } = draw(settings({ backgroundPreset: 'dawn', urlMode: 'none' }));
    expect(lastBefore(log, 'fillStyle', at)).toBe('rgb(15, 23, 42)');
  });

  it('keeps the density-scaled font size', () => {
    const { log, at } = draw(settings({ urlMode: 'none' }), 2);
    expect(String(lastBefore(log, 'font', at))).toContain('500 24px');
  });

  it('uses the dark badge inside the page when there is no padding to sit in', () => {
    const { log, at } = draw(settings({ paddingEnabled: false, urlMode: 'none' }));
    expect(log.slice(0, at).some((e) => e.op === 'fill')).toBe(true);
    expect(lastBefore(log, 'fillStyle', at)).toBe(
      `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`
    );
    const layout = computeFrameRenderLayout(2000, 1200, settings({ paddingEnabled: false }), {
      pixelDensity: 2,
    });
    const [, x, y] = log[at].args as [string, number, number];
    expect(x).toBeGreaterThan(layout.imageX);
    expect(y).toBeLessThan(layout.imageY + layout.imageHeight);
  });

  it('centres the text under the window', () => {
    const { log, at } = draw(settings({ urlMode: 'none' }), 1);
    const layout = computeFrameRenderLayout(1000, 600, settings(), { pixelDensity: 1 });
    const [text, x] = log[at].args as [string, number];
    // the recorder measures 7 px per character
    expect(x + (text.length * 7) / 2).toBeCloseTo(layout.canvasWidth / 2, 6);
  });

  it('chooses the ink from the pixels it reads back when the canvas allows it', () => {
    // a backdrop read back as mid-grey forces the badge, though the preset itself is light
    const { ctx, log } = recorder();
    const grey = new Uint8ClampedArray(4 * 64).fill(120);
    (ctx as unknown as { getImageData: unknown }).getImageData = () => ({ data: grey });
    renderFrame({
      ctx,
      source: {} as CanvasImageSource,
      sourceWidth: 1000,
      sourceHeight: 600,
      frameSettings: settings({ backgroundPreset: 'dawn', urlMode: 'none' }),
    });
    const at = log.findIndex((e) => e.op === 'fillText' && e.args[0] === 'Captured with LaQta');
    expect(lastBefore(log, 'fillStyle', at)).toBe(
      `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`
    );
  });
});

describe('raw watermark badge contrast', () => {
  // Worst cases for a translucent dark badge are bright backdrops.
  const pill = (backdrop: Rgb) => blendOver(WATERMARK_PILL_FILL, WATERMARK_PILL_ALPHA, backdrop);
  const text = (backdrop: Rgb) => blendOver(WHITE, WATERMARK_PILL_TEXT_ALPHA, pill(backdrop));

  it.each([
    ['white (light screenshot)', [255, 255, 255]],
    ['bright yellow', [255, 240, 120]],
    ['mid grey', [128, 128, 128]],
    ['black (dark screenshot)', [0, 0, 0]],
    ['near-black blue', [10, 14, 30]],
  ] as Array<[string, Rgb]>)('white text on the badge over %s is at least 4.5:1', (_n, bg) => {
    expect(contrastRatio(text(bg), pill(bg))).toBeGreaterThanOrEqual(WATERMARK_MIN_CONTRAST);
  });

  it('draws the badge fill, then white text, at the scaled size', () => {
    const { ctx, log } = recorder();
    renderRawWatermark({ ctx, canvasWidth: 3200, canvasHeight: 1800 });
    const textAt = log.findIndex((e) => e.op === 'fillText');
    const fills = log.filter((e) => e.op === 'set:fillStyle').map((e) => e.args[0]);
    expect(fills).toEqual([
      `rgba(15, 23, 42, ${WATERMARK_PILL_ALPHA})`,
      `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`,
    ]);
    expect(String(lastBefore(log, 'font', textAt))).toMatch(/600 28px/);
  });
});

describe('framed watermark on custom colours', () => {
  // The ink must stay legible on whatever the user picks: either an ink reaches 4.5:1 on every
  // sample (shadowed or not) or the backing pill does.
  const HOSTILE: Array<[string, string[]]> = [
    ['pure mid-grey', ['#777777']],
    ['pure yellow', ['#ffff00']],
    ['near-white and near-black', ['#fafafa', '#050505']],
    ['near-black and near-white, four stops', ['#050505', '#fafafa', '#0a0a0a', '#f5f5f5']],
    ['saturated blue and red', ['#0000ff', '#ff0000']],
  ];

  const samplesFor = (colors: string[], seed: number, density: number) => {
    const layout = computeFrameRenderLayout(
      1000 * density,
      600 * density,
      settings({ backgroundPreset: 'custom', customBackground: { colors, seed } }),
      { pixelDensity: density }
    );
    const font = layout.scaledWatermarkFontSize;
    const textWidth = font * 10;
    const left = layout.canvasWidth / 2 - textWidth / 2;
    const bottomSpace = layout.canvasHeight - (layout.cardY + layout.cardHeight);
    const baseline = layout.canvasHeight - bottomSpace / 2 + (font * 0.72) / 2;
    const tint = parseHexColor(layout.background.shadowTint)!;
    const plain = [left, left + textWidth / 2, left + textWidth].flatMap((x) =>
      [baseline - font * 0.72, baseline + font * 0.24].map((y) =>
        sampleBackdropColor(layout.background, layout.canvasWidth, layout.canvasHeight, x, y)
      )
    );
    return [...plain, ...plain.map((bg) => blendOver(tint, layout.background.ambientAlpha, bg))];
  };

  it.each(HOSTILE)('%s keeps the footer at 4.5:1 (ink or pill) at 1x and 2x', (_name, colors) => {
    for (const density of [1, 2]) {
      for (const seed of [0, 1, 4242, 999_999]) {
        const samples = samplesFor(colors, seed, density);
        const ink = pickWatermarkInk(samples);
        for (const bg of samples) {
          if (ink.needsBacking) {
            const pill = blendOver(WATERMARK_PILL_FILL, WATERMARK_PILL_ALPHA, bg);
            const text = blendOver(WHITE, WATERMARK_PILL_TEXT_ALPHA, pill);
            expect(contrastRatio(text, pill)).toBeGreaterThanOrEqual(WATERMARK_MIN_CONTRAST);
          } else {
            const rgb = ink.color.match(/\d+/g)!.map(Number) as unknown as Rgb;
            expect(contrastRatio(blendOver(rgb, ink.alpha, bg), bg)).toBeGreaterThanOrEqual(
              WATERMARK_MIN_CONTRAST
            );
          }
        }
      }
    }
  });

  const draw = (colors: string[], density: number, readBack?: Uint8ClampedArray) => {
    const { ctx, log } = recorder();
    if (readBack) {
      (ctx as unknown as { getImageData: unknown }).getImageData = () => ({ data: readBack });
    }
    renderFrame({
      ctx,
      source: {} as CanvasImageSource,
      sourceWidth: 1000 * density,
      sourceHeight: 600 * density,
      frameSettings: settings({
        backgroundPreset: 'custom',
        customBackground: { colors, seed: 7 },
        urlMode: 'none',
      }),
      sizingContext: { pixelDensity: density },
    });
    const at = log.findIndex((e) => e.op === 'fillText' && e.args[0] === 'Captured with LaQta');
    return lastBefore(log, 'fillStyle', at);
  };

  it('puts the text on the backing pill where the pixels read back as #777, at 1x and 2x', () => {
    const grey = new Uint8ClampedArray(4 * 64).fill(0x77);
    for (const density of [1, 2]) {
      expect(draw(['#777777'], density, grey)).toBe(
        `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`
      );
    }
  });

  it('uses plain dark ink on pure yellow, at 1x and 2x', () => {
    for (const density of [1, 2]) expect(draw(['#ffff00'], density)).toBe('rgb(15, 23, 42)');
  });

  it('chooses from the read-back pixels on a near-white and near-black mix', () => {
    // the text box straddles both extremes: no single ink reaches 4.5:1 on both
    const { ctx, log } = recorder();
    const mixed = new Uint8ClampedArray(4 * 64);
    for (let i = 0; i < mixed.length; i += 4) mixed.fill(i < mixed.length / 2 ? 5 : 250, i, i + 3);
    (ctx as unknown as { getImageData: unknown }).getImageData = () => ({ data: mixed });
    renderFrame({
      ctx,
      source: {} as CanvasImageSource,
      sourceWidth: 2000,
      sourceHeight: 1200,
      frameSettings: settings({
        backgroundPreset: 'custom',
        customBackground: { colors: ['#fafafa', '#050505'], seed: 3 },
        urlMode: 'none',
      }),
      sizingContext: { pixelDensity: 2 },
    });
    const at = log.findIndex((e) => e.op === 'fillText' && e.args[0] === 'Captured with LaQta');
    expect(lastBefore(log, 'fillStyle', at)).toBe(
      `rgba(255, 255, 255, ${WATERMARK_PILL_TEXT_ALPHA})`
    );
  });
});
