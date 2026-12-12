import { describe, expect, it } from 'vitest';
import {
  chooseMarkerTone,
  fitTextBand,
  getBandSearchRect,
  getDarkMarkerColor,
  type PixelWindow,
} from '@/pages/editor/utils/textBand';

/**
 * A page of `background` with words of `ink` (x, width) on rows top..bottom. Words are drawn as
 * letter strokes (2 px of ink, 3 px apart) like real text; `solid` fills them instead.
 */
const page = (
  width: number,
  height: number,
  background: number,
  ink: number,
  words: { x: number; width: number; top: number; bottom: number; solid?: boolean }[]
): PixelWindow => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const inWord = words.some(
        (word) =>
          col >= word.x &&
          col < word.x + word.width &&
          row >= word.top &&
          row <= word.bottom &&
          (word.solid || (col - word.x) % 5 < 2)
      );
      const value = inWord ? ink : background;
      const index = (row * width + col) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  return { data, width, height, x: 0, y: 0 };
};

// Two words on one line (rows 40–55), a third line below (rows 80–95). The first word's ink
// runs 20–76, the second's 90–136.
const words = [
  { x: 20, width: 60, top: 40, bottom: 55 },
  { x: 90, width: 50, top: 40, bottom: 55 },
  { x: 20, width: 120, top: 80, bottom: 95 },
];
const light = page(200, 120, 250, 20, words);
const options = { scale: 1, fallbackHeight: 18, mode: 'line' as const };

describe('fitTextBand', () => {
  it('covers the line under the drag, padded, and not the line below', () => {
    const fit = fitTextBand(light, { x0: 30, y0: 50, x1: 70, y1: 50 }, options);
    expect(fit.found).toBe(true);
    // 16 rows of text: 3 px padding above and below.
    expect(fit.y).toBe(40 - 3);
    expect(fit.height).toBe(16 + 6);
    expect(fit.y + fit.height).toBeLessThan(80);
  });

  it('grows a drag that ends inside a word to the end of that word only', () => {
    const fit = fitTextBand(light, { x0: 30, y0: 48, x1: 100, y1: 48 }, options);
    // Starts in word one, ends in word two: both whole, padded by 3.
    expect(fit.x).toBe(20 - 3);
    expect(fit.x + fit.width).toBe(137 + 3);
  });

  it('does not reach into the next word when the drag ends in a gap', () => {
    const fit = fitTextBand(light, { x0: 25, y0: 48, x1: 85, y1: 48 }, options);
    expect(fit.x + fit.width).toBe(77 + 3);
  });

  it('finds the nearest line when the drag is a little off it', () => {
    const fit = fitTextBand(light, { x0: 30, y0: 62, x1: 70, y1: 62 }, options);
    expect(fit.y).toBe(37);
  });

  it('puts an underline just under the text', () => {
    const fit = fitTextBand(
      light,
      { x0: 30, y0: 50, x1: 70, y1: 50 },
      {
        ...options,
        mode: 'underline',
      }
    );
    expect(fit.y).toBeGreaterThan(55);
    expect(fit.y).toBeLessThan(60);
    expect(fit.height).toBe(2);
    expect(fit.x).toBe(20);
  });

  it('works for light text on a dark UI', () => {
    const dark = page(200, 120, 18, 230, words);
    const fit = fitTextBand(dark, { x0: 30, y0: 50, x1: 70, y1: 50 }, options);
    expect(fit.found).toBe(true);
    expect(fit.y).toBe(37);
  });

  it('falls back to a plain band along the drag on an empty page', () => {
    const blank = page(200, 120, 250, 250, []);
    const fit = fitTextBand(blank, { x0: 30, y0: 50, x1: 90, y1: 50 }, options);
    expect(fit).toEqual({ x: 30, y: 41, width: 60, height: 18, found: false });
  });

  it('ignores a thin rule (not text)', () => {
    const rule = page(200, 120, 250, 20, [{ x: 0, width: 200, top: 50, bottom: 51, solid: true }]);
    expect(fitTextBand(rule, { x0: 30, y0: 50, x1: 90, y1: 50 }, options).found).toBe(false);
  });

  it('covers the descenders of the end words and keeps a word whole across letter gaps', () => {
    // Letters 3 px wide with 5 px gaps; words 12 px apart. The dragged middle word has no
    // descender, the first word does (rows 56–61), like "quick brown".
    const letters = (start: number, count: number, top: number, bottom: number) =>
      Array.from({ length: count }, (_, index) => ({
        x: start + index * 8,
        width: 3,
        top,
        bottom,
        solid: true,
      }));
    const line = [
      ...letters(20, 5, 40, 55),
      { x: 20, width: 3, top: 56, bottom: 61, solid: true },
      ...letters(70, 5, 44, 55),
      ...letters(120, 5, 40, 55),
    ];
    const win = page(200, 120, 250, 20, line);
    const fit = fitTextBand(win, { x0: 48, y0: 50, x1: 80, y1: 50 }, options);
    expect(fit.found).toBe(true);
    const textBottom = fit.y + fit.height;
    expect(textBottom).toBeGreaterThan(61);
    // Starts at the first word's first letter (minus padding), ends after the second word.
    expect(fit.x).toBeLessThan(20);
    expect(fit.x + fit.width).toBeGreaterThan(105);
    expect(fit.x + fit.width).toBeLessThan(120);
  });

  it('does not fit to a filled block, which is no text', () => {
    const block = page(200, 120, 250, 20, [
      { x: 20, width: 160, top: 40, bottom: 60, solid: true },
    ]);
    expect(fitTextBand(block, { x0: 40, y0: 50, x1: 120, y1: 50 }, options).found).toBe(false);
  });

  it('does not fit to a gradient that is ink on only part of the window', () => {
    // Dark at the left, light (background) at the right, and taller than any text line.
    const width = 400;
    const height = 120;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const value = Math.min(250, Math.round(40 + col * 0.8 + row * 0.5));
        data.set([value, value, value, 255], (row * width + col) * 4);
      }
    }
    const ramp = { data, width, height, x: 0, y: 0 };
    expect(fitTextBand(ramp, { x0: 150, y0: 60, x1: 300, y1: 60 }, options).found).toBe(false);
  });

  it('ignores grid lines, on their own and through text', () => {
    // A grid: vertical lines every 12 px and horizontal lines every 30 px, all full length.
    const grid = (col: number, row: number) => col % 12 === 0 || row % 30 === 0;
    const width = 300;
    const height = 120;
    const build = (withText: boolean) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let row = 0; row < height; row += 1) {
        for (let col = 0; col < width; col += 1) {
          const letter =
            withText && row >= 52 && row <= 67 && col >= 40 && col < 160 && col % 5 < 2;
          const value = letter ? 20 : grid(col, row) ? 140 : 250;
          data.set([value, value, value, 255], (row * width + col) * 4);
        }
      }
      return { data, width, height, x: 0, y: 0 };
    };
    const drag = { x0: 60, y0: 58, x1: 120, y1: 58 };
    expect(fitTextBand(build(false), drag, options).found).toBe(false);
    const fit = fitTextBand(build(true), drag, options);
    expect(fit.found).toBe(true);
    // Text rows 52–67 (16 rows, padded 3). Ink columns 40–156, padded 3; column 156 is on a
    // grid line, which is cleared with the rule, so the band ends after 155.
    expect(fit.y).toBe(49);
    expect(fit.height).toBe(22);
    expect(fit.x).toBe(37);
    expect(fit.x + fit.width).toBe(159);
  });

  it('does not fit to a gradient or photo, where everything counts as ink', () => {
    const width = 200;
    const height = 120;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const value = Math.round((col / width) * 255);
        data.set([value, value, value, 255], (row * width + col) * 4);
      }
    }
    const gradient = { data, width, height, x: 0, y: 0 };
    // Across the whole ramp both dark and light ends read as ink, on every row.
    const fit = fitTextBand(gradient, { x0: 10, y0: 60, x1: 190, y1: 60 }, options);
    expect(fit).toEqual({ x: 10, y: 51, width: 180, height: 18, found: false });
  });

  it('searches a window sized by the resolution scale', () => {
    const rect = getBandSearchRect({ x0: 100, y0: 50, x1: 200, y1: 50 }, 2);
    expect(rect).toEqual({ x: 100 - 480, y: 50 - 96, width: 100 + 960, height: 192 });
  });
});

describe('marker tone', () => {
  it('uses the light marker on light pages and the dark one on dark UIs', () => {
    const area = { x: 10, y: 30, width: 150, height: 40 };
    expect(chooseMarkerTone(light, area)).toBe('light');
    expect(chooseMarkerTone(page(200, 120, 24, 230, words), area)).toBe('dark');
  });

  it('decides by the background, not by the text on it', () => {
    // Heavy dark text on white still reads as a light page.
    const bold = page(100, 40, 255, 0, [{ x: 0, width: 45, top: 0, bottom: 39, solid: true }]);
    expect(chooseMarkerTone(bold, { x: 0, y: 0, width: 100, height: 40 })).toBe('light');
  });

  it('derives the dark-UI shade from the marker colour', () => {
    expect(getDarkMarkerColor('#fde047')).toBe('#6a5e1e');
    expect(getDarkMarkerColor('oops')).toBe('#5b4a00');
  });
});
