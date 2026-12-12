// Small colour helpers for the frame: HSL conversion, the background's dominant tint and the
// window palette derived from it.

import type { FrameBackgroundPresetTokens } from '../frameTokens';
import { parseHexColor } from './gradient';

export type Rgb = readonly [number, number, number];

const hexOr = (value: string, fallback: Rgb): Rgb => parseHexColor(value) ?? fallback;

export const toHex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;

export const rgbToHsl = ([r, g, b]: Rgb): [number, number, number] => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
};

export const hslToRgb = (h: number, s: number, l: number): Rgb => {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
};

const tone = (hue: number, sat: number, light: number): string => toHex(hslToRgb(hue, sat, light));

export const rgba = ([r, g, b]: Rgb, alpha: number): string =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;

/**
 * The background's dominant colour: the mean of its mesh points (or its two gradient stops, or
 * its fill). Only its hue and saturation are used, to tint the window material.
 */
export const backgroundTint = (tokens: FrameBackgroundPresetTokens): string => {
  const colors = tokens.mesh?.length
    ? tokens.mesh.map((point) => point.color)
    : [tokens.backgroundColorA, tokens.backgroundColorB ?? tokens.backgroundColorA];
  const parsed = colors.map((c) => parseHexColor(c)).filter((c) => c !== null);
  if (parsed.length === 0) return tokens.backgroundColorA;
  const sum = parsed.reduce<[number, number, number]>(
    (acc, [r, g, b]) => [acc[0] + r, acc[1] + g, acc[2] + b],
    [0, 0, 0]
  );
  return toHex([sum[0] / parsed.length, sum[1] / parsed.length, sum[2] / parsed.length]);
};

/** Colours of the window material, derived from the backdrop's dominant hue. */
export interface WindowPalette {
  surface: string;
  pill: string;
  text: string;
  textDim: string;
  glyph: string;
  glyphDim: string;
  outerStroke: string;
  pageStroke: string;
  separator: string;
}

/**
 * A light or dark tone of the backdrop's hue, low in saturation, so the window and the
 * wallpaper read as one palette. Text and glyph tones stay far from the surface (well over
 * 4.5:1 for text) whatever the hue.
 */
export const deriveWindowPalette = (tintHex: string, theme: 'light' | 'dark'): WindowPalette => {
  const [h, s] = rgbToHsl(hexOr(tintHex, [128, 128, 128]));
  const sat = (k: number, max: number) => Math.min(max, s * k);
  if (theme === 'light') {
    return {
      surface: tone(h, sat(0.6, 0.34), 0.935),
      pill: tone(h, sat(0.55, 0.3), 0.885),
      text: tone(h, sat(0.25, 0.14), 0.2),
      textDim: tone(h, sat(0.2, 0.1), 0.46),
      glyph: tone(h, sat(0.25, 0.14), 0.36),
      glyphDim: tone(h, sat(0.2, 0.1), 0.66),
      outerStroke: 'rgba(0, 0, 0, 0.07)',
      pageStroke: 'rgba(0, 0, 0, 0.07)',
      separator: 'rgba(0, 0, 0, 0.08)',
    };
  }
  return {
    surface: tone(h, sat(0.35, 0.2), 0.135),
    pill: tone(h, sat(0.32, 0.18), 0.2),
    text: tone(h, sat(0.2, 0.1), 0.9),
    textDim: tone(h, sat(0.2, 0.1), 0.62),
    glyph: tone(h, sat(0.2, 0.1), 0.72),
    glyphDim: tone(h, sat(0.2, 0.1), 0.42),
    outerStroke: 'rgba(255, 255, 255, 0.12)',
    pageStroke: 'rgba(255, 255, 255, 0.07)',
    separator: 'rgba(255, 255, 255, 0.08)',
  };
};
