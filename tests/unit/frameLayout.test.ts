import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeFrameRenderLayout,
  renderFrame,
  renderRawWatermark,
  resolveFrameDensity,
} from '@/shared/frameRenderer';
import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE } from '@/shared/canvasLimits';
import { DEFAULT_FRAME_EXPORT_SETTINGS, type FrameExportSettings } from '@/types/settings';
import {
  OutputTooLargeError,
  assertOutputWithinLimits,
  composeFramedImageInBackground,
  composeRawWatermarkedImageInBackground,
} from '@/background/capture/framing';

const settings = (patch: Partial<FrameExportSettings> = {}): FrameExportSettings => ({
  ...DEFAULT_FRAME_EXPORT_SETTINGS,
  ...patch,
});

describe('computeFrameRenderLayout: sizing', () => {
  it('wraps a 1x capture in padding, a 42px toolbar and a 7px inset gutter', () => {
    const layout = computeFrameRenderLayout(1000, 600, settings({ padding: 40 }));
    expect(layout.downScale).toBe(1);
    expect(layout.windowStyle).toBe('inset');
    expect(layout.scaledPadding).toBe(40);
    expect(layout.scaledTopBarHeight).toBe(42);
    expect(layout.scaledGutter).toBe(7);
    expect(layout.canvasWidth).toBe(1000 + 14 + 80);
    expect(layout.canvasHeight).toBe(600 + 42 + 7 + 80);
    expect(layout.cardX).toBe(40);
    expect(layout.cardY).toBe(40);
    expect(layout.cardWidth).toBe(1014);
    expect(layout.cardHeight).toBe(649);
    // the page lands on whole pixels, at its own size (copied 1:1, never resampled)
    expect(layout.imageX).toBe(47);
    expect(layout.imageY).toBe(82);
    expect(layout.imageWidth).toBe(1000);
    expect(layout.imageHeight).toBe(600);
  });

  it('puts the page edge to edge under the toolbar in the flat style', () => {
    const layout = computeFrameRenderLayout(
      1000,
      600,
      settings({ padding: 40, windowStyle: 'flat' })
    );
    expect(layout.scaledGutter).toBe(0);
    expect(layout.canvasWidth).toBe(1000 + 80);
    expect(layout.canvasHeight).toBe(600 + 42 + 80);
    expect(layout.cardWidth).toBe(1000);
    expect(layout.imageX).toBe(layout.cardX);
    expect(layout.imageY).toBe(layout.cardY + 42);
  });

  it('uses the 64px default padding', () => {
    const layout = computeFrameRenderLayout(1000, 600, settings());
    expect(layout.scaledPadding).toBe(64);
  });

  it('drops padding entirely when it is disabled or zero', () => {
    for (const patch of [{ paddingEnabled: false }, { padding: 0 }]) {
      const layout = computeFrameRenderLayout(800, 500, settings(patch));
      expect(layout.scaledPadding).toBe(0);
      expect(layout.canvasWidth).toBe(814);
      expect(layout.canvasHeight).toBe(549);
    }
  });

  it('keeps the card fully inside the canvas', () => {
    for (const [w, h] of [
      [320, 200],
      [1920, 1080],
      [3540, 30_000],
    ]) {
      const l = computeFrameRenderLayout(w, h, settings(), undefined, 40_000_000, MAX_CANVAS_SIDE);
      expect(l.cardX + l.cardWidth).toBeLessThanOrEqual(l.canvasWidth + 1);
      expect(l.cardY + l.cardHeight).toBeLessThanOrEqual(l.canvasHeight + 1);
    }
  });

  it('scales chrome with the bitmap density (retina source vs CSS size)', () => {
    // a 2x screenshot: 2000x1200 device px of a 1000x600 CSS page
    const retina = computeFrameRenderLayout(2000, 1200, settings({ padding: 20 }), {
      sourceCssWidth: 1000,
      sourceCssHeight: 600,
    });
    expect(retina.scaledTopBarHeight).toBe(84);
    expect(retina.scaledPadding).toBe(40);
    const plain = computeFrameRenderLayout(1000, 600, settings({ padding: 20 }));
    expect(retina.scaledTopBarHeight / plain.scaledTopBarHeight).toBe(2);
  });

  it('falls back to the capture scale only when the bitmap/CSS ratio is unknown', () => {
    const unknown = computeFrameRenderLayout(1000, 600, settings(), { captureScale: 2 });
    expect(unknown.frameScale).toBe(2);
    expect(unknown.scaledTopBarHeight).toBe(84);
    // a known CSS size wins over the capture scale
    const known = computeFrameRenderLayout(2000, 1200, settings(), {
      sourceCssWidth: 1000,
      sourceCssHeight: 600,
      captureScale: 3,
    });
    expect(known.frameScale).toBe(2);
    // an explicit density wins over everything
    const explicit = computeFrameRenderLayout(2000, 1200, settings(), {
      pixelDensity: 2.5,
      sourceCssWidth: 1000,
      captureScale: 3,
    });
    expect(explicit.frameScale).toBe(2.5);
  });

  it('ignores invalid density inputs and defaults to 1x', () => {
    for (const ctx of [{ pixelDensity: NaN }, { pixelDensity: -2 }, { captureScale: 0 }, {}]) {
      expect(resolveFrameDensity(1000, 600, ctx)).toBe(1);
    }
  });

  it('keeps tiny frames from vanishing on a downscaled (sub-1x) capture', () => {
    const l = computeFrameRenderLayout(500, 300, settings({ padding: 40 }), {
      sourceCssWidth: 1000,
      sourceCssHeight: 600,
    });
    expect(l.frameScale).toBe(0.5);
    expect(l.scaledTopBarHeight).toBe(21);
    expect(l.scaledPadding).toBe(20);
  });

  it('shares one bar height between the presets', () => {
    const social = computeFrameRenderLayout(1000, 600, settings({ preset: 'social' }));
    const minimal = computeFrameRenderLayout(1000, 600, settings({ preset: 'minimal' }));
    expect(minimal.scaledTopBarHeight).toBe(social.scaledTopBarHeight);
  });

  it('never goes below the minimum chrome sizes for tiny captures', () => {
    const l = computeFrameRenderLayout(40, 30, settings({ padding: 4 }));
    expect(l.scaledTopBarHeight).toBeGreaterThanOrEqual(32);
    expect(l.scaledPadding).toBeGreaterThanOrEqual(16);
    expect(l.canvasWidth).toBeGreaterThanOrEqual(1);
  });

  it('survives zero-sized input without NaN', () => {
    const l = computeFrameRenderLayout(0, 0, settings());
    for (const value of Object.values(l)) {
      if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    }
    expect(l.canvasWidth).toBeGreaterThanOrEqual(1);
  });

  it('falls back to defaults for unknown preset / theme / background values', () => {
    const l = computeFrameRenderLayout(
      500,
      300,
      settings({
        preset: 'bogus' as never,
        theme: 'bogus' as never,
        backgroundPreset: 'bogus' as never,
      })
    );
    expect(l.preset).toBeTruthy();
    expect(l.themeName).toBe('light');
    expect(l.palette.surface).toMatch(/^#[0-9a-f]{6}$/);
    expect(l.background).toBeTruthy();
  });
});

describe('computeFrameRenderLayout: decoration scales with pixel density', () => {
  // The same 1000x600 CSS page captured at 1x, 2x and 3x.
  const at = (density: number, patch: Partial<FrameExportSettings> = {}) =>
    computeFrameRenderLayout(1000 * density, 600 * density, settings(patch), {
      sourceCssWidth: 1000,
      sourceCssHeight: 600,
    });
  const decorations = (l: ReturnType<typeof computeFrameRenderLayout>) => ({
    bar: l.scaledTopBarHeight,
    padding: l.scaledPadding,
    radius: l.scaledRadius,
    shadowBlur: l.scaledShadowBlur,
    shadowY: l.scaledShadowOffsetY,
    contactBlur: l.scaledContactBlur,
    contactY: l.scaledContactOffsetY,
    gutter: l.scaledGutter,
    innerRadius: l.scaledInnerRadius,
    unit: l.scaledUnit,
    stroke: l.scaledStrokeWidth,
    watermarkFont: l.scaledWatermarkFontSize,
    watermarkMargin: l.scaledWatermarkMargin,
    watermarkSpacing: l.scaledWatermarkLetterSpacing,
    watermarkGap: l.scaledWatermarkCardGap,
    canvasWidth: l.canvasWidth,
    canvasHeight: l.canvasHeight,
    imageX: l.imageX,
    imageY: l.imageY,
    cardWidth: l.cardWidth,
    cardHeight: l.cardHeight,
  });

  it('keeps 1x output at the CSS-pixel sizes', () => {
    const l = at(1, { padding: 40 });
    expect(decorations(l)).toMatchObject({
      bar: 42,
      padding: 40,
      radius: 14,
      shadowBlur: 56,
      shadowY: 22,
      contactBlur: 4,
      contactY: 1,
      gutter: 7,
      innerRadius: 8,
      unit: 1,
      stroke: 1,
      watermarkFont: 12,
      watermarkMargin: 14,
    });
  });

  it('makes a 2x export the 1x export at exactly double size, in both window styles', () => {
    for (const windowStyle of ['inset', 'flat'] as const) {
      const one = decorations(at(1, { windowStyle }));
      const two = decorations(at(2, { windowStyle }));
      for (const key of Object.keys(one) as Array<keyof typeof one>) {
        expect(two[key]).toBe(one[key] * 2);
      }
    }
  });

  it.each([2, 3, 5])('multiplies every decoration by exactly %sx', (density) => {
    const base = decorations(at(1, { padding: 40 }));
    const scaled = decorations(at(density, { padding: 40 }));
    for (const key of Object.keys(base) as Array<keyof typeof base>) {
      expect(scaled[key]).toBeCloseTo(base[key] * density, 6);
    }
  });

  it('keeps the bar a constant share of the image across densities', () => {
    const share = (l: ReturnType<typeof computeFrameRenderLayout>) =>
      l.scaledTopBarHeight / l.cardHeight;
    expect(share(at(2))).toBeCloseTo(share(at(1)), 6);
    expect(share(at(3))).toBeCloseTo(share(at(1)), 6);
    const padShare = (l: ReturnType<typeof computeFrameRenderLayout>) =>
      l.scaledPadding / l.canvasWidth;
    expect(padShare(at(2))).toBeCloseTo(padShare(at(1)), 2);
    expect(padShare(at(3))).toBeCloseTo(padShare(at(1)), 2);
  });

  it('treats the user padding as CSS px, scaled by density', () => {
    expect(at(1, { padding: 96 }).scaledPadding).toBe(96);
    expect(at(2, { padding: 96 }).scaledPadding).toBe(192);
    expect(at(3, { padding: 96 }).scaledPadding).toBe(288);
    expect(at(3, { paddingEnabled: false }).scaledPadding).toBe(0);
  });

  it('is not capped below the density: a 4824px-wide framed export keeps a readable bar', () => {
    // a 2412 CSS px page at 2x, the size that exposed the bug
    const l = computeFrameRenderLayout(4552, 4000, settings({ padding: 40 }), {
      pixelDensity: 2,
    });
    expect(l.scaledTopBarHeight).toBe(84);
    expect(l.scaledPadding).toBe(80);
    expect(l.scaledWatermarkFontSize).toBe(24);
  });

  it('applies the fit-to-limits downscale on top, uniformly', () => {
    const exact = computeFrameRenderLayout(6000, 30_000, settings(), { pixelDensity: 3 }, Infinity);
    const fit = computeFrameRenderLayout(6000, 30_000, settings(), { pixelDensity: 3 }, 40_000_000);
    expect(fit.downScale).toBeLessThan(1);
    expect(fit.frameScale).toBe(3);
    expect(fit.scaledWatermarkFontSize).toBeCloseTo(
      exact.scaledWatermarkFontSize * fit.downScale,
      6
    );
    expect(fit.scaledWatermarkMargin).toBeCloseTo(exact.scaledWatermarkMargin * fit.downScale, 6);
  });

  it('draws the watermark and title with the scaled font and margin', () => {
    const fonts = (density: number) => {
      const fontsSet: string[] = [];
      const log: Array<{ op: string; args: unknown[] }> = [];
      const ctx = new Proxy(
        {},
        {
          get: (_t, name: string) =>
            name === 'measureText'
              ? (t: string) => ({ width: t.length * 7 })
              : name === 'createLinearGradient'
                ? () => ({ addColorStop: () => undefined })
                : (...args: unknown[]) => log.push({ op: name, args }),
          set: (_t, name: string, value) => {
            if (name === 'font') fontsSet.push(String(value));
            return true;
          },
        }
      ) as never;
      const frame = settings({ watermarkEnabled: true });
      renderFrame({
        ctx,
        source: {} as CanvasImageSource,
        sourceWidth: 1000 * density,
        sourceHeight: 600 * density,
        frameSettings: frame,
        sizingContext: { pixelDensity: density },
        metadata: { pageTitle: 'Doc' },
      });
      const wm = log.find((e) => e.args[0] === 'Captured with LaQta')!;
      return { fonts: fontsSet, wmY: wm.args[2] as number };
    };
    const one = fonts(1);
    const two = fonts(2);
    // address text, then the watermark
    expect(one.fonts).toEqual([
      expect.stringContaining('500 12.5px'),
      expect.stringContaining('500 12px'),
    ]);
    expect(two.fonts).toEqual([
      expect.stringContaining('500 25px'),
      expect.stringContaining('500 24px'),
    ]);
    // the watermark caps are centred in the bottom padding (64 CSS px by default)
    const canvasHeight1 = 600 + 42 + 7 + 128;
    const capHeight = 12 * 0.72;
    expect(one.wmY).toBeCloseTo(canvasHeight1 - 32 + capHeight / 2, 6);
    expect(two.wmY).toBeCloseTo((canvasHeight1 - 32 + capHeight / 2) * 2, 6);
  });
});

describe('computeFrameRenderLayout: downscaling keeps proportions', () => {
  it('scales every dimension by the same factor and stays within limits', () => {
    const exact = computeFrameRenderLayout(5000, 40_000, settings(), undefined, Infinity);
    const l = computeFrameRenderLayout(
      5000,
      40_000,
      settings(),
      undefined,
      40_000_000,
      MAX_CANVAS_SIDE
    );
    expect(l.downScale).toBeLessThan(1);
    expect(l.canvasWidth).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(l.canvasHeight).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(l.scaledPadding).toBeCloseTo(exact.scaledPadding * l.downScale, 6);
    expect(l.scaledTopBarHeight).toBeCloseTo(exact.scaledTopBarHeight * l.downScale, 6);
    expect(l.cardWidth).toBeCloseTo((5000 + 2 * 7) * l.downScale, 6);
    expect(l.imageWidth).toBeCloseTo(5000 * l.downScale, 6);
    expect(l.scaledGutter).toBeCloseTo(exact.scaledGutter * l.downScale, 6);
    expect(l.canvasWidth / l.canvasHeight).toBeCloseTo(exact.canvasWidth / exact.canvasHeight, 2);
  });

  it('respects the pixel budget for wide-and-tall captures', () => {
    const l = computeFrameRenderLayout(9000, 9000, settings(), undefined, 40_000_000);
    expect(l.canvasWidth * l.canvasHeight).toBeLessThanOrEqual(40_000_000 * 1.001);
  });
});

/** A 2D context stub that records every call and property write in order. */
const recordingCtx = () => {
  const log: Array<{ op: string; args: unknown[] }> = [];
  const props: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get(_t, name: string) {
        if (name === 'measureText') return (text: string) => ({ width: text.length * 7 });
        if (name === 'createLinearGradient') {
          return (...args: unknown[]) => {
            log.push({ op: name, args });
            return { addColorStop: (...a: unknown[]) => log.push({ op: 'addColorStop', args: a }) };
          };
        }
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
const texts = (log: Array<{ op: string; args: unknown[] }>) =>
  log.filter((e) => e.op === 'fillText').map((e) => e.args[0]);

describe('renderFrame', () => {
  const source = { tag: 'bitmap' } as unknown as CanvasImageSource;

  it('draws backdrop, then the window, then the screenshot under the toolbar, then the outline', () => {
    const { ctx, log } = recordingCtx();
    const frame = settings({ watermarkEnabled: false });
    const layout = computeFrameRenderLayout(1000, 600, frame);
    renderFrame({
      ctx,
      source,
      sourceWidth: 1000,
      sourceHeight: 600,
      frameSettings: frame,
      layout,
    });

    const firstFill = log.findIndex((e) => e.op === 'fillRect');
    expect(log[firstFill].args).toEqual([0, 0, layout.canvasWidth, layout.canvasHeight]);
    const draw = log.filter((e) => e.op === 'drawImage');
    expect(draw).toHaveLength(1);
    expect(draw[0].args).toEqual([source, layout.imageX, layout.imageY, 1000, 600]);
    expect(layout.imageY).toBe(layout.cardY + layout.scaledTopBarHeight);
    expect(log.indexOf(draw[0])).toBeGreaterThan(firstFill);
    // clip is active when the image is drawn, and the border stroke comes after the restore
    const clipAt = log.findIndex((e) => e.op === 'clip');
    expect(clipAt).toBeGreaterThan(-1);
    expect(clipAt).toBeLessThan(log.indexOf(draw[0]));
    expect(log.slice(log.indexOf(draw[0])).some((e) => e.op === 'stroke')).toBe(true);
  });

  it('draws the image at the downscaled size when the layout was downscaled', () => {
    const { ctx, log } = recordingCtx();
    const frame = settings({ watermarkEnabled: false });
    const layout = computeFrameRenderLayout(
      3540,
      30_000,
      frame,
      undefined,
      40_000_000,
      MAX_CANVAS_SIDE
    );
    renderFrame({
      ctx,
      source,
      sourceWidth: 3540,
      sourceHeight: 30_000,
      frameSettings: frame,
      layout,
    });
    const draw = log.find((e) => e.op === 'drawImage')!;
    expect(draw.args[3]).toBeCloseTo(3540 * layout.downScale, 6);
    expect(draw.args[4]).toBeCloseTo(30_000 * layout.downScale, 6);
  });

  it('computes its own layout when none is given', () => {
    const { ctx, log } = recordingCtx();
    renderFrame({
      ctx,
      source,
      sourceWidth: 400,
      sourceHeight: 300,
      frameSettings: settings({ watermarkEnabled: false }),
    });
    expect(log.some((e) => e.op === 'drawImage')).toBe(true);
  });

  it('adds the watermark text only when enabled', () => {
    const on = recordingCtx();
    renderFrame({
      ctx: on.ctx,
      source,
      sourceWidth: 400,
      sourceHeight: 300,
      frameSettings: settings({ watermarkEnabled: true }),
      metadata: { pageTitle: 'Doc' },
    });
    expect(texts(on.log)).toContain('Captured with LaQta');
    const off = recordingCtx();
    renderFrame({
      ctx: off.ctx,
      source,
      sourceWidth: 400,
      sourceHeight: 300,
      frameSettings: settings({ watermarkEnabled: false }),
      metadata: { pageTitle: 'Doc' },
    });
    expect(texts(off.log)).not.toContain('Captured with LaQta');
  });

  it.each([
    ['title', { pageTitle: 'Doc', domain: 'a.com', url: 'https://a.com/x' }, ['Doc']],
    ['domain', { pageTitle: 'Doc', domain: 'a.com', url: 'https://a.com/x' }, ['a.com']],
    // URL mode drops the scheme and draws the path as a second, dimmer run
    ['url', { pageTitle: 'Doc', domain: 'a.com', url: 'https://a.com/x?q=1' }, ['a.com', '/x?q=1']],
    ['url', { pageTitle: 'Doc', domain: 'a.com', url: 'https://a.com/' }, ['a.com']],
    ['title', {}, ['Page Capture']],
    ['domain', { pageTitle: 'Doc' }, ['Doc']],
    ['url', { domain: 'a.com' }, ['a.com']],
  ] as const)('address text for urlMode %s with %j is %j', (urlMode, metadata, expected) => {
    const { ctx, log } = recordingCtx();
    renderFrame({
      ctx,
      source,
      sourceWidth: 2000,
      sourceHeight: 800,
      frameSettings: settings({ urlMode, watermarkEnabled: false }),
      metadata,
    });
    expect(texts(log)).toEqual(expected);
  });

  it('draws no title in "none" mode', () => {
    const { ctx, log } = recordingCtx();
    renderFrame({
      ctx,
      source,
      sourceWidth: 800,
      sourceHeight: 400,
      frameSettings: settings({ urlMode: 'none', watermarkEnabled: false }),
      metadata: { pageTitle: 'Doc' },
    });
    expect(texts(log)).toEqual([]);
  });

  it('truncates a title that does not fit the address pill with an ellipsis', () => {
    const { ctx, log } = recordingCtx();
    const title = 'A very long page title that cannot possibly fit in a small browser tab';
    renderFrame({
      ctx,
      source,
      sourceWidth: 300,
      sourceHeight: 200,
      frameSettings: settings({ watermarkEnabled: false }),
      metadata: { pageTitle: title },
    });
    const [drawn] = texts(log) as string[];
    expect(drawn.endsWith('\u2026')).toBe(true);
    expect(drawn.length).toBeLessThan(title.length);
  });

  it('clips the page to its inner radius in an inset window, and not in a flat one', () => {
    const clipRects = (windowStyle: 'inset' | 'flat') => {
      const { ctx, log } = recordingCtx();
      const frame = settings({ windowStyle, watermarkEnabled: false });
      const layout = computeFrameRenderLayout(1000, 600, frame);
      renderFrame({
        ctx,
        source,
        sourceWidth: 1000,
        sourceHeight: 600,
        frameSettings: frame,
        layout,
      });
      const drawAt = log.findIndex((e) => e.op === 'drawImage');
      const clips = log.slice(0, drawAt).filter((e) => e.op === 'clip').length;
      return { clips, layout, log };
    };
    expect(clipRects('inset').clips).toBe(2);
    expect(clipRects('flat').clips).toBe(1);
  });

  it('keeps the flat window outline off the screenshot (even-odd clip outside the window)', () => {
    const { ctx, log } = recordingCtx();
    const frame = settings({ windowStyle: 'flat', watermarkEnabled: false });
    renderFrame({ ctx, source, sourceWidth: 800, sourceHeight: 500, frameSettings: frame });
    const drawAt = log.findIndex((e) => e.op === 'drawImage');
    expect(log.slice(drawAt).some((e) => e.op === 'clip' && e.args[0] === 'evenodd')).toBe(true);
  });

  it('drops the navigation glyphs on a narrow window but keeps the address', () => {
    const glyphStrokes = (width: number) => {
      const { ctx, log } = recordingCtx();
      renderFrame({
        ctx,
        source,
        sourceWidth: width,
        sourceHeight: 200,
        frameSettings: settings({ urlMode: 'domain', watermarkEnabled: false }),
        metadata: { domain: 'a.com', url: 'https://a.com/' },
      });
      return { arcs: log.filter((e) => e.op === 'arc').length, texts: texts(log) };
    };
    const wide = glyphStrokes(1000);
    const narrow = glyphStrokes(220);
    expect(wide.arcs).toBeGreaterThan(narrow.arcs);
    expect(narrow.texts).toEqual(['a.com']);
  });

  it('falls back to a canvas gradient for mesh presets when pixels cannot be written', () => {
    const mesh = recordingCtx();
    renderFrame({
      ctx: mesh.ctx,
      source,
      sourceWidth: 300,
      sourceHeight: 200,
      frameSettings: settings({ backgroundPreset: 'aurora', watermarkEnabled: false }),
    });
    expect(mesh.log.some((e) => e.op === 'createLinearGradient')).toBe(true);
    const solid = recordingCtx();
    renderFrame({
      ctx: solid.ctx,
      source,
      sourceWidth: 300,
      sourceHeight: 200,
      frameSettings: settings({ backgroundPreset: 'paper', watermarkEnabled: false }),
    });
    expect(solid.log.some((e) => e.op === 'createLinearGradient')).toBe(false);
  });
});

describe('renderRawWatermark', () => {
  it('places the badge inside the bottom-right corner of the canvas', () => {
    const { ctx, log } = recordingCtx();
    renderRawWatermark({ ctx, canvasWidth: 1600, canvasHeight: 900 });
    const text = log.find((e) => e.op === 'fillText')!;
    expect(text.args[0]).toBe('Captured with LaQta');
    expect(text.args[1] as number).toBeGreaterThan(800);
    expect(text.args[2] as number).toBeGreaterThan(450);
    expect(text.args[2] as number).toBeLessThan(900);
  });

  it('never positions the badge off-canvas on a tiny image', () => {
    const { ctx, log } = recordingCtx();
    renderRawWatermark({ ctx, canvasWidth: 20, canvasHeight: 10 });
    const text = log.find((e) => e.op === 'fillText')!;
    expect(text.args[1] as number).toBeGreaterThanOrEqual(0);
    expect(text.args[2] as number).toBeGreaterThanOrEqual(0);
  });
});

describe('assertOutputWithinLimits', () => {
  it('accepts sizes at the limits and rejects anything over', () => {
    expect(() => assertOutputWithinLimits(MAX_CANVAS_SIDE, 10)).not.toThrow();
    expect(() => assertOutputWithinLimits(MAX_CANVAS_SIDE + 1, 10)).toThrow(OutputTooLargeError);
    expect(() => assertOutputWithinLimits(10, MAX_CANVAS_SIDE + 1)).toThrow(OutputTooLargeError);
    const side = Math.floor(Math.sqrt(MAX_CANVAS_AREA)) + 1;
    expect(() => assertOutputWithinLimits(side, side)).toThrow(OutputTooLargeError);
  });

  it('names the offending size in the message', () => {
    expect(() => assertOutputWithinLimits(20_000, 5)).toThrow(/20000x5/);
  });
});

describe('background framing compose', () => {
  afterEach(() => vi.unstubAllGlobals());

  class FakeOffscreenCanvas {
    static instances: FakeOffscreenCanvas[] = [];
    ops: Array<{ op: string; args: unknown[] }> = [];
    constructor(
      public width: number,
      public height: number
    ) {
      FakeOffscreenCanvas.instances.push(this);
    }
    getContext() {
      const ops = this.ops;
      return new Proxy(
        {},
        {
          get: (_t, name: string) =>
            name === 'measureText'
              ? (t: string) => ({ width: t.length * 7 })
              : name === 'createLinearGradient'
                ? () => ({ addColorStop: () => undefined })
                : (...args: unknown[]) => ops.push({ op: name, args }),
          set: () => true,
        }
      );
    }
    async convertToBlob({ type }: { type: string }) {
      return new Blob(['x'], { type });
    }
  }

  const stubBrowser = (bitmap = { width: 800, height: 600, close: vi.fn() }) => {
    FakeOffscreenCanvas.instances = [];
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => bitmap)
    );
    return bitmap;
  };

  it('throws a clear error when OffscreenCanvas is unavailable', async () => {
    await expect(
      composeFramedImageInBackground('QQ==', 'image/png', settings(), 'image/png')
    ).rejects.toThrow('not supported');
    await expect(
      composeRawWatermarkedImageInBackground('QQ==', 'image/png', 'image/png')
    ).rejects.toThrow('not supported');
  });

  it('renders onto a canvas sized by the layout and returns the encoded blob', async () => {
    const bitmap = stubBrowser();
    const out = await composeFramedImageInBackground(
      'QQ==',
      'image/png',
      settings({ padding: 40 }),
      'image/png'
    );
    const canvas = FakeOffscreenCanvas.instances[0];
    expect(canvas.width).toBe(800 + 14 + 80);
    expect(canvas.height).toBe(600 + 42 + 7 + 80);
    expect(out.blob).toBeInstanceOf(Blob);
    expect(out.mime).toBe('image/png');
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('downscales oversized frames to fit the canvas limits instead of failing', async () => {
    stubBrowser({ width: 3540, height: 30_000, close: vi.fn() });
    await composeFramedImageInBackground('QQ==', 'image/png', settings(), 'image/png');
    const canvas = FakeOffscreenCanvas.instances[0];
    expect(canvas.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(canvas.height).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
  });

  it('raw watermark path keeps the source size when it fits, and downscales when it does not', async () => {
    stubBrowser({ width: 800, height: 600, close: vi.fn() });
    await composeRawWatermarkedImageInBackground('QQ==', 'image/png', 'image/png');
    expect(FakeOffscreenCanvas.instances[0]).toMatchObject({ width: 800, height: 600 });

    stubBrowser({ width: 20_000, height: 100, close: vi.fn() });
    await composeRawWatermarkedImageInBackground('QQ==', 'image/png', 'image/png');
    expect(FakeOffscreenCanvas.instances[0].width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
  });

  it('closes the bitmap and propagates the error when canvas encoding fails', async () => {
    const bitmap = stubBrowser();
    FakeOffscreenCanvas.prototype.convertToBlob = async () => {
      throw new Error('encode failed');
    };
    await expect(
      composeRawWatermarkedImageInBackground('QQ==', 'image/png', 'image/png')
    ).rejects.toThrow('encode failed');
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});
