import { describe, expect, it, vi } from 'vitest';
import { fillFrameBackground } from '@/shared/frame/background';
import {
  buildGradientLut,
  fillGradientPixels,
  parseHexColor,
  type LinearGradientSpec,
} from '@/shared/frame/gradient';
import { createMeshRaster, evaluateMeshColor } from '@/shared/frame/mesh';
import { createAmbientShadow, createContactShadow } from '@/shared/frame/shadow';
import { computeFrameRenderLayout } from '@/shared/frameRenderer';
import { BACKGROUND_PRESET_TOKENS, FRAME_BACKGROUND_PRESET_ORDER } from '@/shared/frameTokens';
import { DEFAULT_FRAME_EXPORT_SETTINGS, type FrameBackgroundPreset } from '@/types/settings';

const unpack = (px: number): [number, number, number] => {
  const bytes = new Uint8Array(new Uint32Array([px]).buffer);
  return [bytes[0], bytes[1], bytes[2]];
};

const A: [number, number, number] = [0, 0, 0];
const B: [number, number, number] = [200, 100, 50];

const render = (spec: LinearGradientSpec, w: number, h: number) => {
  const out = new Uint32Array(w * h);
  fillGradientPixels(out, buildGradientLut(spec.colorA, spec.colorB), spec, 0, 0, w, h);
  return out;
};

describe('parseHexColor', () => {
  it('parses 3 and 6 digit hex and rejects other syntaxes', () => {
    expect(parseHexColor('#020617')).toEqual([2, 6, 23]);
    expect(parseHexColor('#fff')).toEqual([255, 255, 255]);
    expect(parseHexColor('rgb(1,2,3)')).toBeNull();
    expect(parseHexColor('red')).toBeNull();
  });
});

describe('fillGradientPixels', () => {
  it('hits the endpoint colours at the corners of a diagonal gradient', () => {
    const w = 400;
    const h = 300;
    const out = render({ x0: 0, y0: 0, x1: w, y1: h, colorA: A, colorB: B }, w, h);
    expect(unpack(out[0])).toEqual([0, 0, 0]);
    expect(unpack(out[w * h - 1])).toEqual(B);
  });

  it('interpolates the midpoint and runs from the start corner to the end corner', () => {
    const w = 1000;
    const h = 1000;
    const out = render({ x0: 0, y0: 0, x1: w, y1: h, colorA: A, colorB: B }, w, h);
    // The centre pixel sits at t = 0.5.
    expect(unpack(out[500 * w + 500])).toEqual([100, 50, 25]);
    const red = (x: number, y: number) => unpack(out[y * w + x])[0];
    expect(red(900, 900)).toBeGreaterThan(red(100, 100));
    // Isolines are perpendicular to the gradient line: on a square canvas (x, y) and (y, x) match.
    expect(red(900, 100)).toBe(red(100, 900));
  });

  it('follows the gradient direction', () => {
    const w = 100;
    const h = 100;
    const down = render({ x0: 0, y0: 0, x1: 0, y1: h, colorA: A, colorB: B }, w, h);
    expect(unpack(down[5 * w + 10])[0]).toBeLessThan(unpack(down[90 * w + 10])[0]);
    expect(unpack(down[50 * w + 3])).toEqual(unpack(down[50 * w + 97]));
    const left = render({ x0: w, y0: 0, x1: 0, y1: 0, colorA: A, colorB: B }, w, h);
    expect(unpack(left[50 * w + 5])[0]).toBeGreaterThan(unpack(left[50 * w + 95])[0]);
  });

  it('is not dithered: axis-aligned rows are constant and values change monotonically', () => {
    const w = 3000;
    const h = 8;
    const out = render({ x0: 0, y0: 0, x1: 0, y1: 3000, colorA: A, colorB: B }, w, h);
    for (let y = 0; y < h; y += 1) {
      const first = out[y * w];
      for (let x = 1; x < w; x += 1) expect(out[y * w + x]).toBe(first);
    }
    const horizontal = render({ x0: 0, y0: 0, x1: w, y1: 0, colorA: A, colorB: B }, w, 3);
    for (let x = 0; x < w; x += 1) {
      expect(horizontal[w + x]).toBe(horizontal[x]);
      expect(horizontal[2 * w + x]).toBe(horizontal[x]);
    }
    let prev = -1;
    for (let x = 0; x < w; x += 1) {
      const red = unpack(horizontal[x])[0];
      expect(red).toBeGreaterThanOrEqual(prev);
      prev = red;
    }
  });

  it('honours the origin offset so bands match a single full render', () => {
    const w = 321;
    const h = 77;
    const spec = { x0: 0, y0: 0, x1: w, y1: h, colorA: A, colorB: B };
    const full = render(spec, w, h);
    const lut = buildGradientLut(A, B);
    const band = new Uint32Array(100 * 20);
    fillGradientPixels(band, lut, spec, 150, 31, 100, 20);
    for (let r = 0; r < 20; r += 1) {
      for (let c = 0; c < 100; c += 1) {
        expect(band[r * 100 + c]).toBe(full[(31 + r) * w + 150 + c]);
      }
    }
  });

  it('clamps outside the gradient line and handles a degenerate line', () => {
    const out = render({ x0: 40, y0: 0, x1: 60, y1: 0, colorA: A, colorB: B }, 100, 1);
    expect(unpack(out[0])).toEqual([0, 0, 0]);
    expect(unpack(out[99])).toEqual(B);
    const flat = render({ x0: 5, y0: 5, x1: 5, y1: 5, colorA: A, colorB: B }, 4, 4);
    expect(unpack(flat[0])).toEqual(B);
  });
});

describe('mesh backgrounds', () => {
  const dawn = BACKGROUND_PRESET_TOKENS.dawn;

  it('is close to each point colour at that point', () => {
    const [w, h] = [1600, 1000];
    for (const point of dawn.mesh!) {
      const rgb = evaluateMeshColor(dawn.mesh!, dawn.meshSpread, w, h, point.x * w, point.y * h)!;
      const target = parseHexColor(point.color)!;
      // neighbours pull a little, but the point's own colour dominates
      for (let c = 0; c < 3; c += 1) expect(Math.abs(rgb[c] - target[c])).toBeLessThan(24);
    }
  });

  it('rasterises within one level of the exact field (no dithering noise)', () => {
    const [w, h] = [640, 400];
    const raster = createMeshRaster(dawn.mesh!, dawn.meshSpread, w, h)!;
    const out = new Uint32Array(w * h);
    raster.fill(out, 0, 0, w, h);
    let worst = 0;
    for (let y = 3; y < h; y += 37) {
      for (let x = 5; x < w; x += 41) {
        const exact = evaluateMeshColor(dawn.mesh!, dawn.meshSpread, w, h, x + 0.5, y + 0.5)!;
        const got = unpack(out[y * w + x]);
        for (let c = 0; c < 3; c += 1) worst = Math.max(worst, Math.abs(got[c] - exact[c]));
      }
    }
    expect(worst).toBeLessThanOrEqual(1.5);
  });

  it('gives every mesh preset 3 to 5 parseable points and two swatch colours', () => {
    for (const id of FRAME_BACKGROUND_PRESET_ORDER) {
      const t = BACKGROUND_PRESET_TOKENS[id];
      expect(parseHexColor(t.backgroundColorA)).not.toBeNull();
      if (t.backgroundMode !== 'mesh') continue;
      expect(t.mesh!.length).toBeGreaterThanOrEqual(3);
      expect(t.mesh!.length).toBeLessThanOrEqual(5);
      for (const p of t.mesh!) expect(parseHexColor(p.color)).not.toBeNull();
      expect(parseHexColor(t.backgroundColorB!)).not.toBeNull();
    }
  });
});

describe('window shadows', () => {
  const card = { x: 100, y: 100, width: 400, height: 300 };
  const run = (apply: (o: Uint32Array, x: number, y: number, w: number, r: number) => void) => {
    const [w, h] = [600, 500];
    const out = new Uint32Array(w * h).fill(0xffffffff);
    apply(out, 0, 0, w, h);
    return (x: number, y: number) => unpack(out[y * w + x])[0];
  };

  it('darkens most just below the window and fades to nothing far away', () => {
    const ambient = createAmbientShadow(
      { ...card, y: card.y + 22, sigma: 28, rgb: [0, 0, 0], alpha: 0.3 },
      600
    )!;
    const at = run(ambient.apply);
    expect(at(300, 410)).toBeLessThan(at(300, 470));
    expect(at(300, 470)).toBeLessThan(255);
    expect(at(5, 5)).toBe(255);
  });

  it('keeps the contact shadow to a thin ring around the edge', () => {
    const contact = createContactShadow({
      ...card,
      sigma: 2,
      rgb: [0, 0, 0],
      alpha: 0.4,
      radius: 14,
    })!;
    const at = run(contact.apply);
    expect(at(300, 401)).toBeLessThan(255);
    expect(at(300, 430)).toBe(255);
  });

  it('skips a shadow with no strength', () => {
    expect(createAmbientShadow({ ...card, sigma: 10, rgb: [0, 0, 0], alpha: 0 }, 600)).toBeNull();
  });
});

describe('fillFrameBackground', () => {
  class FakeImageData {
    constructor(
      public data: Uint8ClampedArray,
      public width: number,
      public height: number
    ) {}
  }
  const makeCtx = () => ({
    fillStyle: '' as unknown,
    fillRect: vi.fn(),
    putImageData: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  });
  const layoutFor = (backgroundPreset: FrameBackgroundPreset, patch = {}) =>
    computeFrameRenderLayout(800, 600, {
      ...DEFAULT_FRAME_EXPORT_SETTINGS,
      backgroundPreset,
      ...patch,
    });

  it('paints a solid preset as computed pixels too, so the shadows can be blended in', () => {
    vi.stubGlobal('ImageData', FakeImageData);
    try {
      const ctx = makeCtx();
      const layout = layoutFor('paper');
      expect(fillFrameBackground(ctx as never, layout)).toBe(true);
      expect(ctx.putImageData).toHaveBeenCalled();
      expect(ctx.fillRect).not.toHaveBeenCalled();
      expect(ctx.createLinearGradient).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reports no painted shadows when there is no padding to cast them into', () => {
    vi.stubGlobal('ImageData', FakeImageData);
    try {
      const ctx = makeCtx();
      expect(fillFrameBackground(ctx as never, layoutFor('dawn', { paddingEnabled: false }))).toBe(
        false
      );
      expect(ctx.putImageData).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('paints mesh presets with putImageData and leaves only the window interior unpainted', () => {
    vi.stubGlobal('ImageData', FakeImageData);
    try {
      const ctx = makeCtx();
      const layout = layoutFor('dawn');
      fillFrameBackground(ctx as never, layout);
      expect(ctx.createLinearGradient).not.toHaveBeenCalled();
      expect(ctx.fillRect).not.toHaveBeenCalled();
      const calls = ctx.putImageData.mock.calls as unknown as [FakeImageData, number, number][];
      expect(calls.length).toBeGreaterThan(0);
      const { canvasWidth: cw, canvasHeight: ch } = layout;
      const inset = layout.scaledRadius + 2;
      const painted = new Uint8Array(cw * ch);
      for (const [img, x, y] of calls) {
        for (let r = 0; r < img.height; r += 1) {
          for (let c = 0; c < img.width; c += 1) painted[(y + r) * cw + x + c] += 1;
        }
      }
      let unpainted = 0;
      for (let y = 0; y < ch; y += 1) {
        for (let x = 0; x < cw; x += 1) {
          const inside =
            x >= layout.cardX + inset &&
            x < layout.cardX + layout.cardWidth - inset &&
            y >= layout.cardY + inset &&
            y < layout.cardY + layout.cardHeight - inset;
          const count = painted[y * cw + x];
          if (inside) {
            if (count === 0) unpainted += 1;
          } else {
            expect(count).toBe(1);
          }
        }
      }
      expect(unpainted).toBeGreaterThan(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('falls back to the canvas gradient when ImageData is unavailable', () => {
    const ctx = makeCtx();
    expect(fillFrameBackground(ctx as never, layoutFor('midnight'))).toBe(false);
    expect(ctx.createLinearGradient).toHaveBeenCalled();
    expect(ctx.putImageData).not.toHaveBeenCalled();
  });
});
