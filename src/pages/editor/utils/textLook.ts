// The text presets (Plain, Halo, Label, Note, Key) as plain numbers and colours, shared by the
// Konva text and the inline editor so what is typed looks exactly like the committed text.
import type { TextAlign, TextStyleMode, TextWeight } from '@/types/annotation';
import { getContrastInk, measureText, MIN_TEXT_WIDTH, TEXT_LINE_HEIGHT } from './textMeasure';

/** The Key preset always sets its text in the monospace font. */
export const MONO_FONT = 'JetBrains Mono';

export interface FontGroup {
  label: string;
  fonts: readonly string[];
}

/** The font picker's groups. Mono is bundled locally like the rest (MV3 can't load web fonts). */
export const FONT_GROUPS: readonly FontGroup[] = [
  { label: 'Sans', fonts: ['Poppins', 'Manrope'] },
  { label: 'Display', fonts: ['Space Grotesk'] },
  { label: 'Hand', fonts: ['Kalam', 'Permanent Marker'] },
  { label: 'Mono', fonts: [MONO_FONT] },
  { label: 'Arabic', fonts: ['El Messiri', 'Rakkas'] },
];

export interface TextBoxLook {
  fill: string;
  /** Border drawn inside the box edge, so the box keeps its size. */
  stroke: string | null;
  strokeWidth: number;
  radius: number;
  padX: number;
  padY: number;
  /** A soft drop shadow (Note). */
  shadow: { color: string; blur: number; offsetY: number } | null;
  /** A solid edge under the box, like a key cap's side (Key). */
  base: { color: string; offsetY: number } | null;
}

export interface TextLook {
  style: TextStyleMode;
  textColor: string;
  fontFamily: string;
  fontWeight: TextWeight;
  /** An outline behind the glyphs in the contrasting ink; `width` is the full stroke width. */
  halo: { color: string; width: number } | null;
  box: TextBoxLook | null;
}

const HEX = /^#([0-9a-f]{6})$/i;

const parseHex = (color: string): [number, number, number] | null => {
  const match = HEX.exec(color.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const toHex = (rgb: readonly number[]) =>
  `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

/** Mixes `color` toward `target` by `amount` (0 keeps the colour, 1 is the target). */
export const mixColor = (color: string, target: string, amount: number): string => {
  const from = parseHex(color);
  const to = parseHex(target);
  if (!from || !to) return color;
  return toHex(from.map((channel, index) => channel + (to[index] - channel) * amount));
};

/** Relative luminance (WCAG) of a #rrggbb colour, 0–1; unknown colours count as mid grey. */
export const getLuminance = (color: string): number => {
  const rgb = parseHex(color);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const SLATE = '#0f172a';

interface TextLookInput {
  style: TextStyleMode;
  ink: string;
  fontFamily: string;
  fontWeight?: TextWeight;
  /** In the unit the look is drawn in (image or stage pixels); every size scales with it. */
  fontSize: number;
}

export const getTextLook = ({
  style,
  ink,
  fontFamily,
  fontWeight = 'normal',
  fontSize,
}: TextLookInput): TextLook => {
  const em = fontSize;
  const base = { style, textColor: ink, fontFamily, fontWeight, halo: null, box: null };
  switch (style) {
    case 'halo':
      // Follows the ink: dark or saturated ink gets a white halo, light ink a dark one.
      return { ...base, halo: { color: getContrastInk(ink), width: Math.max(2, em * 0.2) } };
    case 'label':
      return {
        ...base,
        textColor: getContrastInk(ink),
        box: {
          fill: ink,
          stroke: null,
          strokeWidth: 0,
          radius: em * 0.3,
          padX: em * 0.38,
          padY: em * 0.14,
          shadow: null,
          base: null,
        },
      };
    case 'note': {
      const isLightInk = getLuminance(ink) > 0.6;
      return {
        ...base,
        textColor: getLuminance(ink) > 0.3 ? '#1e293b' : mixColor(ink, SLATE, 0.25),
        box: {
          fill: isLightInk ? '#fffbeb' : mixColor(ink, '#ffffff', 0.86),
          stroke: isLightInk ? '#e2e8f0' : mixColor(ink, '#ffffff', 0.55),
          strokeWidth: Math.max(1, em * 0.06),
          radius: em * 0.22,
          padX: em * 0.55,
          padY: em * 0.35,
          shadow: { color: 'rgba(15, 23, 42, 0.18)', blur: em * 0.35, offsetY: em * 0.12 },
          base: null,
        },
      };
    }
    case 'key':
      return {
        ...base,
        fontFamily: MONO_FONT,
        textColor: getLuminance(ink) < 0.2 ? ink : SLATE,
        box: {
          fill: '#f8fafc',
          stroke: '#cbd5e1',
          strokeWidth: Math.max(1, em * 0.06),
          radius: em * 0.22,
          padX: em * 0.42,
          padY: em * 0.1,
          shadow: null,
          base: { color: '#94a3b8', offsetY: Math.max(1, em * 0.1) },
        },
      };
    default:
      return base;
  }
};

export interface TextLayoutInput {
  text: string;
  x: number;
  fontSize: number;
  fontFamily: string;
  fontWeight?: TextWeight;
  style: TextStyleMode;
  ink: string;
  /** False when the user set a width by resizing; the text then wraps at `width`. */
  autoWidth?: boolean;
  width?: number | null;
}

export interface TextLayout {
  look: TextLook;
  /** Width of the text itself; Konva's Text and the editor use it, and align within it. */
  textWidth: number;
  textHeight: number;
  /** Set when the text wraps, either at its own width or at the image edge. */
  wrapWidth: number | null;
  /** True when an auto-width text reached the image edge and wraps there. */
  wrapsAtEdge: boolean;
  /** The preset's box around the text, relative to the text origin. */
  box: { x: number; y: number; width: number; height: number } | null;
}

/**
 * Where a text and its box go. Auto-width text grows with what is typed until it would pass the
 * image's right edge, then wraps there. Every size is in the unit of `fontSize` and `x`.
 */
export const layoutText = (input: TextLayoutInput, imageWidth?: number): TextLayout => {
  const look = getTextLook({
    style: input.style,
    ink: input.ink,
    fontFamily: input.fontFamily,
    fontWeight: input.fontWeight,
    fontSize: input.fontSize,
  });
  const weight = input.fontWeight ?? 'normal';
  const isAuto = input.autoWidth !== false;
  const padX = look.box?.padX ?? 0;
  const haloOut = look.halo ? look.halo.width / 2 : 0;

  let wrapWidth: number | null = isAuto ? null : Math.max(MIN_TEXT_WIDTH, input.width || 0);
  let measured = measureText(input.text, input.fontSize, look.fontFamily, wrapWidth, weight);
  let wrapsAtEdge = false;

  if (isAuto && typeof imageWidth === 'number' && imageWidth > 0) {
    const room = imageWidth - input.x - padX - haloOut;
    if (measured.contentWidth > room) {
      wrapWidth = Math.max(input.fontSize * 2, room);
      measured = measureText(input.text, input.fontSize, look.fontFamily, wrapWidth, weight);
      wrapsAtEdge = true;
    }
  }

  // Auto-width text hugs its widest line (one px of slack keeps Konva from wrapping it again);
  // a resized text keeps the width the user gave it.
  const textWidth = isAuto
    ? Math.max(1, Math.ceil(measured.contentWidth) + 1)
    : (wrapWidth ?? MIN_TEXT_WIDTH);
  const textHeight = Math.max(measured.height, input.fontSize * TEXT_LINE_HEIGHT);
  const box = look.box
    ? {
        x: -look.box.padX,
        y: -look.box.padY,
        width: textWidth + look.box.padX * 2,
        height: textHeight + look.box.padY * 2,
      }
    : null;

  return { look, textWidth, textHeight, wrapWidth, wrapsAtEdge, box };
};

/** CSS for the inline editor so the text being typed has the preset's look. */
export const getTextLookCss = (look: TextLook, align: TextAlign = 'left') => {
  const css: Record<string, string> = {
    color: look.textColor,
    caretColor: look.textColor,
    fontFamily: look.fontFamily,
    fontWeight: look.fontWeight === 'bold' ? '700' : '400',
    textAlign: align,
    background: 'transparent',
    boxShadow: 'none',
    borderRadius: '0',
    padding: '0',
    webkitTextStroke: '0',
    paintOrder: 'normal',
  };
  if (look.halo) {
    // Stroke under the fill, as Konva draws it with fillAfterStrokeEnabled.
    css.webkitTextStroke = `${look.halo.width}px ${look.halo.color}`;
    css.paintOrder = 'stroke fill';
  }
  const box = look.box;
  if (box) {
    const shadows: string[] = [];
    if (box.stroke && box.strokeWidth > 0) {
      shadows.push(`inset 0 0 0 ${box.strokeWidth}px ${box.stroke}`);
    }
    if (box.base) shadows.push(`0 ${box.base.offsetY}px 0 ${box.base.color}`);
    if (box.shadow) {
      shadows.push(`0 ${box.shadow.offsetY}px ${box.shadow.blur}px ${box.shadow.color}`);
    }
    css.background = box.fill;
    css.borderRadius = `${box.radius}px`;
    css.padding = `${box.padY}px ${box.padX}px`;
    css.boxShadow = shadows.length ? shadows.join(', ') : 'none';
  }
  return css;
};
