// The user's own background: their 1-4 colour stops laid out as a mesh by a seed, with the same
// tokens (tone, shadow tint and strength, fallback colours) the presets carry, so the renderer,
// the window tint and the watermark ink treat it exactly like a preset.

import {
  BACKGROUND_PRESET_TOKENS,
  type FrameBackgroundPresetTokens,
  type FrameMeshPoint,
} from '../frameTokens';
import {
  DEFAULT_FRAME_CUSTOM_BACKGROUND,
  normalizeFrameCustomBackground,
  type FrameBackgroundChoice,
  type FrameCustomBackground,
} from '../../types/settings';
import { hslToRgb, rgbToHsl, toHex, type Rgb } from './color';
import { parseHexColor } from './gradient';

/** Small deterministic PRNG (mulberry32): the same seed always gives the same layout. */
const seededRandom = (seed: number): (() => number) => {
  let a = (seed + 0x6d2b79f5) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const luminance = ([r, g, b]: Rgb): number => {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

const shiftLightness = (rgb: Rgb, delta: number): string => {
  const [h, s, l] = rgbToHsl(rgb);
  return toHex(hslToRgb(h, s, Math.min(0.97, Math.max(0.03, l + delta))));
};

/** Corner anchors and the centre; the seed orders and nudges them. */
const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
  [0.5, 0.5],
];
const JITTER = 0.5;
const SPREAD_MIN = 0.26;
const SPREAD_RANGE = 0.12;

/**
 * Mesh tokens for a custom background. One stop becomes a soft solid: the colour with a slightly
 * lighter and a slightly darker glow. Two or four stops take the four corners, three take the
 * corners and the centre (one colour repeats). The seed shuffles which anchor each colour gets,
 * nudges every point and picks the blob size; the colours never change.
 */
export const customBackgroundTokens = (
  custom: FrameCustomBackground
): FrameBackgroundPresetTokens => {
  const valid = normalizeFrameCustomBackground(custom) ?? DEFAULT_FRAME_CUSTOM_BACKGROUND;
  const rgbs = valid.colors.map((c) => parseHexColor(c) as Rgb);
  const random = seededRandom(valid.seed);

  const stops =
    rgbs.length === 1
      ? [
          valid.colors[0],
          shiftLightness(rgbs[0], 0.06),
          valid.colors[0],
          shiftLightness(rgbs[0], -0.06),
          valid.colors[0],
        ]
      : valid.colors;
  const count = rgbs.length === 1 || rgbs.length === 3 ? 5 : 4;
  const anchors = ANCHORS.slice(0, count).map((a) => [...a] as [number, number]);
  for (let i = anchors.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [anchors[i], anchors[j]] = [anchors[j], anchors[i]];
  }
  const nudge = (v: number) => Math.min(1.15, Math.max(-0.15, v + (random() - 0.5) * JITTER));
  const mesh: FrameMeshPoint[] = anchors.map(([x, y], i) => ({
    x: Math.round(nudge(x) * 1000) / 1000,
    y: Math.round(nudge(y) * 1000) / 1000,
    color: stops[i % stops.length],
  }));
  const meshSpread = Math.round((SPREAD_MIN + random() * SPREAD_RANGE) * 1000) / 1000;

  // Light or dark by mean luminance, split where white and black text contrast equally.
  const meanLuminance = rgbs.reduce((sum, rgb) => sum + luminance(rgb), 0) / rgbs.length;
  const tone = meanLuminance >= 0.18 ? 'light' : 'dark';
  // Shadow tinted towards the darkest stop's hue, deep and muted, like the presets.
  const darkest = rgbs.reduce((a, b) => (luminance(b) < luminance(a) ? b : a));
  const [h, s] = rgbToHsl(darkest);
  const shadowTint = toHex(hslToRgb(h, Math.min(0.6, s), tone === 'light' ? 0.18 : 0.05));
  const sorted = [...valid.colors].sort(
    (a, b) => luminance(parseHexColor(a) as Rgb) - luminance(parseHexColor(b) as Rgb)
  );

  return {
    label: 'Custom',
    backgroundMode: 'mesh',
    backgroundColorA: sorted[0],
    backgroundColorB: rgbs.length === 1 ? shiftLightness(rgbs[0], 0.06) : sorted[sorted.length - 1],
    mesh,
    meshSpread,
    tone,
    shadowTint,
    ambientAlpha: tone === 'light' ? 0.24 : 0.55,
    contactAlpha: tone === 'light' ? 0.17 : 0.35,
  };
};

/** Tokens for whatever the settings select: a preset, or the custom colours. */
export const resolveFrameBackgroundTokens = (
  choice: FrameBackgroundChoice,
  custom: FrameCustomBackground
): FrameBackgroundPresetTokens =>
  choice === 'custom'
    ? customBackgroundTokens(custom)
    : (BACKGROUND_PRESET_TOKENS[choice] ?? BACKGROUND_PRESET_TOKENS.dawn);
