import { DEFAULT_IMAGE_QUALITY } from './quality';
import type { FrameBackgroundPreset, FramePreset } from '../types/settings';

export interface FramePresetTokens {
  /** Outer window corner radius, CSS px. */
  cardRadius: number;
  /** Corner radius of the page inside an inset window, CSS px. */
  innerRadius: number;
  /** Wide ambient shadow: blur and downward offset, CSS px. */
  shadowBlur: number;
  shadowY: number;
  /** Tight contact shadow that seats the window on the backdrop, CSS px. */
  contactBlur: number;
  contactY: number;
}

/** One colour point of a mesh background; `x` and `y` are fractions of the canvas size. */
export interface FrameMeshPoint {
  x: number;
  y: number;
  color: string;
}

export interface FrameBackgroundPresetTokens {
  label: string;
  backgroundMode: 'solid' | 'gradient' | 'mesh';
  /**
   * For `solid`, the fill. For `gradient` and `mesh`, two representative colours, used by the
   * renderer's fallback when it cannot write pixels.
   */
  backgroundColorA: string;
  backgroundColorB?: string;
  /** Mesh colour points (3 to 5), blended in OKLab with gaussian weights. */
  mesh?: readonly FrameMeshPoint[];
  /** Gaussian width of each mesh point, as a fraction of the canvas diagonal. */
  meshSpread?: number;
  /** Whether the backdrop reads light or dark (drives shadow strength). */
  tone: 'light' | 'dark';
  /** Colour the ambient shadow is tinted towards: the backdrop's own deep tone. */
  shadowTint: string;
  /** Opacity of the ambient and contact shadows on this backdrop. */
  ambientAlpha: number;
  contactAlpha: number;
}

export const PRESET_TOKENS: Record<FramePreset, FramePresetTokens> = {
  minimal: {
    cardRadius: 12,
    innerRadius: 6,
    shadowBlur: 32,
    shadowY: 12,
    contactBlur: 3,
    contactY: 1,
  },
  social: {
    cardRadius: 14,
    innerRadius: 8,
    shadowBlur: 56,
    shadowY: 22,
    contactBlur: 4,
    contactY: 1,
  },
};

export const FRAME_BACKGROUND_PRESET_ORDER: FrameBackgroundPreset[] = [
  'dawn',
  'mist',
  'sorbet',
  'sage',
  'aurora',
  'lagoon',
  'ember',
  'midnight',
  'paper',
];

export const BACKGROUND_PRESET_TOKENS: Record<FrameBackgroundPreset, FrameBackgroundPresetTokens> =
  {
    dawn: {
      label: 'Dawn',
      backgroundMode: 'mesh',
      backgroundColorA: '#fccab0',
      backgroundColorB: '#cfc5f5',
      mesh: [
        { x: 0.0, y: 0.0, color: '#fccab0' },
        { x: 0.55, y: 0.0, color: '#fbd9c9' },
        { x: 1.0, y: 0.1, color: '#f3bfd8' },
        { x: 0.05, y: 1.0, color: '#fde3bb' },
        { x: 0.95, y: 0.95, color: '#cfc5f5' },
      ],
      meshSpread: 0.3,
      tone: 'light',
      shadowTint: '#4a2a3e',
      ambientAlpha: 0.24,
      contactAlpha: 0.16,
    },
    mist: {
      label: 'Mist',
      backgroundMode: 'mesh',
      backgroundColorA: '#cfe2fb',
      backgroundColorB: '#d4f0e6',
      mesh: [
        { x: 0.0, y: 0.0, color: '#c9ddfb' },
        { x: 1.0, y: 0.15, color: '#dcd8fb' },
        { x: 0.1, y: 1.0, color: '#cdeee3' },
        { x: 0.95, y: 0.95, color: '#e6eefb' },
      ],
      meshSpread: 0.32,
      tone: 'light',
      shadowTint: '#1f3352',
      ambientAlpha: 0.22,
      contactAlpha: 0.16,
    },
    sorbet: {
      label: 'Sorbet',
      backgroundMode: 'mesh',
      backgroundColorA: '#ffb7a1',
      backgroundColorB: '#e3c4ff',
      mesh: [
        { x: 0.0, y: 0.05, color: '#ffb59e' },
        { x: 0.6, y: 0.0, color: '#ffd29a' },
        { x: 1.0, y: 0.45, color: '#ffbfdc' },
        { x: 0.1, y: 1.0, color: '#ffc6cf' },
        { x: 0.85, y: 1.0, color: '#ddc4ff' },
      ],
      meshSpread: 0.28,
      tone: 'light',
      shadowTint: '#5a2233',
      ambientAlpha: 0.26,
      contactAlpha: 0.18,
    },
    sage: {
      label: 'Sage',
      backgroundMode: 'mesh',
      backgroundColorA: '#c6e5d0',
      backgroundColorB: '#b9dfdc',
      mesh: [
        { x: 0.0, y: 0.0, color: '#c6e5d0' },
        { x: 1.0, y: 0.0, color: '#e9f0c4' },
        { x: 0.0, y: 1.0, color: '#d5ecd9' },
        { x: 1.0, y: 1.0, color: '#b9dfdc' },
        { x: 0.5, y: 0.5, color: '#d9eedb' },
      ],
      meshSpread: 0.3,
      tone: 'light',
      shadowTint: '#2c3a2a',
      ambientAlpha: 0.22,
      contactAlpha: 0.16,
    },
    aurora: {
      label: 'Aurora',
      backgroundMode: 'mesh',
      backgroundColorA: '#1c1858',
      backgroundColorB: '#a33783',
      mesh: [
        { x: 0.0, y: 0.0, color: '#1c1858' },
        { x: 0.95, y: 0.0, color: '#5b2ba3' },
        { x: 0.0, y: 1.0, color: '#14527e' },
        { x: 1.0, y: 1.0, color: '#a33783' },
        { x: 0.45, y: 0.6, color: '#2c2a7e' },
      ],
      meshSpread: 0.28,
      tone: 'dark',
      shadowTint: '#0b0726',
      ambientAlpha: 0.55,
      contactAlpha: 0.35,
    },
    lagoon: {
      label: 'Lagoon',
      backgroundMode: 'mesh',
      backgroundColorA: '#0a3f4c',
      backgroundColorB: '#178a83',
      mesh: [
        { x: 0.0, y: 0.0, color: '#0a3f4c' },
        { x: 0.85, y: 0.05, color: '#178a83' },
        { x: 0.0, y: 1.0, color: '#04202d' },
        { x: 1.0, y: 1.0, color: '#0f4f5c' },
        { x: 0.4, y: 0.55, color: '#0b4b57' },
      ],
      meshSpread: 0.28,
      tone: 'dark',
      shadowTint: '#011418',
      ambientAlpha: 0.55,
      contactAlpha: 0.35,
    },
    ember: {
      label: 'Ember',
      backgroundMode: 'mesh',
      backgroundColorA: '#4a0f1f',
      backgroundColorB: '#b44e27',
      mesh: [
        { x: 0.0, y: 0.0, color: '#4c1024' },
        { x: 1.0, y: 0.0, color: '#8f2a2a' },
        { x: 0.0, y: 1.0, color: '#7a2445' },
        { x: 1.0, y: 1.0, color: '#b44e27' },
      ],
      meshSpread: 0.32,
      tone: 'dark',
      shadowTint: '#1c0409',
      ambientAlpha: 0.55,
      contactAlpha: 0.35,
    },
    midnight: {
      label: 'Midnight',
      backgroundMode: 'mesh',
      backgroundColorA: '#090d1e',
      backgroundColorB: '#232c62',
      mesh: [
        { x: 0.0, y: 0.0, color: '#090d1e' },
        { x: 0.9, y: 0.05, color: '#232c62' },
        { x: 0.0, y: 1.0, color: '#121634' },
        { x: 1.0, y: 1.0, color: '#0a1730' },
        { x: 0.5, y: 0.5, color: '#0e1330' },
      ],
      meshSpread: 0.3,
      tone: 'dark',
      shadowTint: '#000000',
      ambientAlpha: 0.6,
      contactAlpha: 0.4,
    },
    paper: {
      label: 'Paper',
      backgroundMode: 'solid',
      backgroundColorA: '#ebebee',
      tone: 'light',
      shadowTint: '#1c1c28',
      ambientAlpha: 0.2,
      contactAlpha: 0.16,
    },
  };

const withAlpha = (hex: string, alpha: number): string => {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${a}` : hex;
};

/**
 * CSS `background` that approximates a preset for picker swatches: one soft radial glow per mesh
 * point over a diagonal of the two representative colours. Close to the rendered mesh at
 * thumbnail size, and cheap for the browser.
 */
export const frameBackgroundCss = (tokens: FrameBackgroundPresetTokens): string => {
  const base = tokens.backgroundColorB
    ? `linear-gradient(135deg, ${tokens.backgroundColorA}, ${tokens.backgroundColorB})`
    : tokens.backgroundColorA;
  if (tokens.backgroundMode !== 'mesh' || !tokens.mesh?.length) return base;
  const glows = tokens.mesh.map(
    ({ x, y, color }) =>
      `radial-gradient(circle at ${Math.round(x * 100)}% ${Math.round(y * 100)}%, ${color} 0%, ${withAlpha(color, 0)} 72%)`
  );
  return [...glows, base].join(', ');
};

export const DEFAULT_FRAME_TITLE = 'Page Capture';

/**
 * Encoder options for framed or watermarked exports. `imageQuality` is the configured
 * 0-100 quality (the same value the capture used); the canvas APIs want 0-1. PNG is lossless.
 */
export const getFramedImageExportOptions = (
  mime: string,
  imageQuality: number = DEFAULT_IMAGE_QUALITY
): { mime: 'image/png' | 'image/jpeg' | 'image/webp'; quality?: number } => {
  if (mime === 'image/webp' || mime === 'image/jpeg') {
    const percent = Number.isFinite(imageQuality) ? imageQuality : DEFAULT_IMAGE_QUALITY;
    return { mime, quality: Math.min(100, Math.max(0, percent)) / 100 };
  }
  return { mime: 'image/png' };
};
