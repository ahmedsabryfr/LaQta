import type { ResolvedQualityPreset } from '@/shared/quality';
import type {
  Breakpoint,
  ImageFormat,
  OutputAction,
  QualityPreset,
  Toast,
  ToastVariant,
} from './common';

export type FrameTheme = 'dark' | 'light';
/** The popup theme choice. `system` follows `prefers-color-scheme`. */
export type ThemePreference = 'light' | 'dark' | 'system';
export type FramePreset = 'minimal' | 'social';
export type FrameUrlMode = 'none' | 'title' | 'domain' | 'url';
/** `inset`: the page sits inside the tinted window material with a thin gutter. `flat`: the page
 * runs edge to edge under the toolbar. */
export type FrameWindowStyle = 'inset' | 'flat';
/**
 * Background presets: eight mesh gradients (four light, four deep) and one plain neutral.
 * `midnight`, `lagoon`, `aurora` and `ember` keep their names from version 4 with a new look; the
 * retired names map to the closest new preset in `normalizeFrameExportSettings`.
 */
export type FrameBackgroundPreset =
  'dawn' | 'mist' | 'sorbet' | 'sage' | 'aurora' | 'lagoon' | 'ember' | 'midnight' | 'paper';

export const FRAME_BACKGROUND_PRESET_VALUES = [
  'dawn',
  'mist',
  'sorbet',
  'sage',
  'aurora',
  'lagoon',
  'ember',
  'midnight',
  'paper',
] as const satisfies readonly FrameBackgroundPreset[];

/** What the frame paints behind the window: one of the presets, or the user's own colours. */
export type FrameBackgroundChoice = FrameBackgroundPreset | 'custom';

/**
 * The user's own background: 1 to 4 colour stops (`#rrggbb`) blended as a mesh, and the seed that
 * lays the mesh out. Shuffling changes only the seed. Kept while a preset is selected, so going
 * back to Custom restores it.
 */
export interface FrameCustomBackground {
  colors: string[];
  seed: number;
}

export const FRAME_CUSTOM_COLORS_MIN = 1;
export const FRAME_CUSTOM_COLORS_MAX = 4;
export const FRAME_CUSTOM_SEED_MAX = 999_999;

export const DEFAULT_FRAME_CUSTOM_BACKGROUND: FrameCustomBackground = {
  colors: ['#ffb38a', '#ff7eb6', '#7aa7ff'],
  seed: 1,
};

/** `#rgb`, `#rrggbb` (with or without `#`) to lowercase `#rrggbb`; anything else to null. */
export const normalizeFrameHexColor = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1];
  return `#${hex.toLowerCase()}`;
};

/**
 * A valid custom background, or null. Every stop must be a hex colour and there must be 1 to 4 of
 * them; a missing or non-numeric seed gets the default, and the seed is rounded and clamped.
 */
export const normalizeFrameCustomBackground = (value: unknown): FrameCustomBackground | null => {
  if (!value || typeof value !== 'object') return null;
  const { colors, seed } = value as { colors?: unknown; seed?: unknown };
  if (
    !Array.isArray(colors) ||
    colors.length < FRAME_CUSTOM_COLORS_MIN ||
    colors.length > FRAME_CUSTOM_COLORS_MAX
  ) {
    return null;
  }
  const normalized = colors.map(normalizeFrameHexColor);
  if (normalized.some((c) => c === null)) return null;
  const finiteSeed =
    typeof seed === 'number' && Number.isFinite(seed)
      ? Math.round(seed)
      : DEFAULT_FRAME_CUSTOM_BACKGROUND.seed;
  return {
    colors: normalized as string[],
    seed: Math.min(FRAME_CUSTOM_SEED_MAX, Math.max(0, finiteSeed)),
  };
};

/** Version 4 presets that no longer exist, mapped to the closest version 5 preset. */
export const RETIRED_FRAME_BACKGROUND_PRESETS: Readonly<Record<string, FrameBackgroundPreset>> = {
  graphite: 'midnight',
  sunset: 'ember',
  meadow: 'lagoon',
  blush: 'sorbet',
};

/** First settings version with the mesh backgrounds and the toolbar window. */
const FRAME_SETTINGS_V5 = 5;

const clampFramePadding = (value: number): number => {
  const snapped = Math.round(value / 4) * 4;
  return Math.min(96, Math.max(0, snapped));
};

const isFrameBackgroundPreset = (value: unknown): value is FrameBackgroundPreset =>
  typeof value === 'string' &&
  (FRAME_BACKGROUND_PRESET_VALUES as readonly string[]).includes(value);

const normalizeFrameBackgroundPreset = (value: unknown): FrameBackgroundPreset => {
  if (isFrameBackgroundPreset(value)) return value;
  if (typeof value === 'string' && Object.hasOwn(RETIRED_FRAME_BACKGROUND_PRESETS, value)) {
    return RETIRED_FRAME_BACKGROUND_PRESETS[value];
  }
  return 'dawn';
};

const normalizeFrameUrlMode = (value: unknown): FrameUrlMode => {
  if (value === 'none' || value === 'title' || value === 'domain' || value === 'url') {
    return value;
  }
  if (value === 'hidden') {
    return 'none';
  }
  if (value === 'full') {
    return 'url';
  }
  return 'title';
};

export interface FrameExportSettings {
  settingsVersion: number;
  frameEnabled: boolean;
  /** Window material: a light or dark tone of the background's hue. */
  theme: FrameTheme;
  preset: FramePreset;
  backgroundPreset: FrameBackgroundChoice;
  /** The user's own colours; used when `backgroundPreset` is `custom`, kept otherwise. */
  customBackground: FrameCustomBackground;
  paddingEnabled: boolean;
  padding: number;
  urlMode: FrameUrlMode;
  watermarkEnabled: boolean;
  windowStyle: FrameWindowStyle;
}

export const DEFAULT_FRAME_EXPORT_SETTINGS: FrameExportSettings = {
  settingsVersion: FRAME_SETTINGS_V5,
  frameEnabled: true,
  theme: 'light',
  preset: 'social',
  backgroundPreset: 'dawn',
  customBackground: DEFAULT_FRAME_CUSTOM_BACKGROUND,
  paddingEnabled: true,
  padding: 64,
  urlMode: 'title',
  watermarkEnabled: true,
  windowStyle: 'inset',
};

/**
 * Fills in and repairs frame settings, and migrates older versions:
 * - Retired background names map to the closest current preset; a missing or unknown one gets
 *   the default (`dawn`).
 * - A missing padding gets the default (64). A stored padding is kept (snapped to 4, 0-96),
 *   including the old default of 40: it cannot be told apart from a deliberate choice.
 * - Before version 5 the window theme had no control and always held its default (`dark`), so
 *   settings from those versions move to the new default. From version 5 on it is a choice.
 * - `windowStyle` is new in version 5 and defaults to `inset`.
 * - `customBackground` is repaired or reset to the default; `custom` with no valid colours to
 *   fall back on becomes the default background.
 */
export const normalizeFrameExportSettings = (
  value?: Partial<FrameExportSettings>
): FrameExportSettings => {
  const merged = {
    ...DEFAULT_FRAME_EXPORT_SETTINGS,
    ...(value || {}),
  };
  const storedVersion = value?.settingsVersion;
  const fromBeforeV5 = typeof storedVersion === 'number' && storedVersion < FRAME_SETTINGS_V5;
  const theme: FrameTheme = fromBeforeV5
    ? DEFAULT_FRAME_EXPORT_SETTINGS.theme
    : value?.theme === 'dark' || value?.theme === 'light'
      ? value.theme
      : DEFAULT_FRAME_EXPORT_SETTINGS.theme;
  const preset: FramePreset = merged.preset === 'minimal' ? 'minimal' : 'social';
  const paddingEnabled = typeof value?.paddingEnabled === 'boolean' ? value.paddingEnabled : true;
  const padding =
    typeof value?.padding === 'number' && Number.isFinite(value.padding)
      ? clampFramePadding(value.padding)
      : DEFAULT_FRAME_EXPORT_SETTINGS.padding;
  const windowStyle: FrameWindowStyle =
    value?.windowStyle === 'flat' || value?.windowStyle === 'inset'
      ? value.windowStyle
      : DEFAULT_FRAME_EXPORT_SETTINGS.windowStyle;
  const storedCustom = normalizeFrameCustomBackground(value?.customBackground);
  const customBackground = storedCustom ?? {
    ...DEFAULT_FRAME_CUSTOM_BACKGROUND,
    colors: [...DEFAULT_FRAME_CUSTOM_BACKGROUND.colors],
  };
  const backgroundPreset: FrameBackgroundChoice =
    value?.backgroundPreset === 'custom'
      ? storedCustom
        ? 'custom'
        : DEFAULT_FRAME_EXPORT_SETTINGS.backgroundPreset
      : normalizeFrameBackgroundPreset(value?.backgroundPreset);
  // Migrate the retired temporary hide: an expired one means the watermark is back on, one still
  // running becomes a permanent off, and with no hide a stored `false` stays off.
  const legacyUntil = (merged as { watermarkDisabledUntil?: unknown }).watermarkDisabledUntil;
  const watermarkEnabled =
    typeof legacyUntil === 'number' && Number.isFinite(legacyUntil)
      ? legacyUntil <= Date.now()
      : value?.watermarkEnabled !== false;
  delete (merged as { watermarkDisabledUntil?: unknown }).watermarkDisabledUntil;
  delete (merged as { watermarkDisabledAt?: unknown }).watermarkDisabledAt;

  return {
    ...merged,
    settingsVersion: DEFAULT_FRAME_EXPORT_SETTINGS.settingsVersion,
    theme,
    preset,
    backgroundPreset,
    customBackground,
    paddingEnabled,
    padding,
    urlMode: normalizeFrameUrlMode(value?.urlMode),
    watermarkEnabled,
    windowStyle,
  };
};

export interface EngagementPromptState {
  /** When the extension first ran; the install-age gate counts from here. */
  installedAt: number | null;
  /** When the user last pressed "Not now" (or acted on a prompt). Starts the cooldown. */
  lastPromptedAt: number | null;
  /** How many times the user pressed "Not now" in total. */
  dismissCount: number;
  hasRated: boolean;
  hasStarred: boolean;
  /** The user acted on the combined card, so no prompt returns. Not set by the old flow. */
  completed: boolean;
}

export const DEFAULT_ENGAGEMENT_PROMPT_STATE: EngagementPromptState = {
  installedAt: null,
  lastPromptedAt: null,
  dismissCount: 0,
  hasRated: false,
  hasStarred: false,
  completed: false,
};

const finiteOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

export const normalizeEngagementPromptState = (value?: unknown): EngagementPromptState => {
  const raw = asRecord(value);
  const dismissCount =
    typeof raw.dismissCount === 'number' && Number.isFinite(raw.dismissCount)
      ? Math.max(0, Math.floor(raw.dismissCount))
      : 0;
  return {
    installedAt: finiteOrNull(raw.installedAt),
    lastPromptedAt: finiteOrNull(raw.lastPromptedAt),
    dismissCount,
    hasRated: raw.hasRated === true,
    hasStarred: raw.hasStarred === true,
    completed: raw.completed === true,
  };
};

/**
 * Builds the engagement state from the separate `reviewPrompt` and `starPrompt` objects that
 * earlier versions stored. A rate or star prompt that was handled without rating or starring
 * was a "Not now", so each counts as one dismissal.
 */
export const migrateLegacyPromptState = (
  reviewPrompt: unknown,
  starPrompt: unknown
): EngagementPromptState => {
  const review = asRecord(reviewPrompt);
  const star = asRecord(starPrompt);
  const reviewAt = finiteOrNull(review.lastPromptedAt);
  const starAt = finiteOrNull(star.lastPromptedAt);
  const hasRated = review.hasRated === true;
  const hasStarred = star.hasStarred === true;
  const stamps = [reviewAt, starAt].filter((at): at is number => at !== null);

  return {
    installedAt: finiteOrNull(review.installedAt),
    lastPromptedAt: stamps.length > 0 ? Math.max(...stamps) : null,
    dismissCount:
      (reviewAt !== null && !hasRated ? 1 : 0) + (starAt !== null && !hasStarred ? 1 : 0),
    hasRated,
    hasStarred,
    completed: false,
  };
};

export interface Settings {
  delayMs: number;
  prefix: string;
  imageFormat: ImageFormat;
  qualityPreset: QualityPreset;
  theme: ThemePreference;
  enableKeyboardShortcuts: boolean;
  highQualityFullPage: boolean;
  singleCaptureDefaultAction: OutputAction | null;
  breakpoints: Breakpoint[];
  screenshotCount: number;
  hasSeenResizeInfo: boolean;
  enableBreakpointMode: boolean; // NEW: toggle to show breakpoint mode option
  frameExportSettings: FrameExportSettings;
  engagementPrompt: EngagementPromptState;
  /** Local (unpacked) builds only: check for a newer release when the popup opens. */
  checkForUpdates: boolean;
}

export type CaptureMode = 'single' | 'breakpoint';
export type BreakpointSource = 'tailwind' | 'bootstrap' | 'custom';

export interface UIState {
  activeTab: 'capture' | 'breakpoints';
  showAdvanced: boolean;
  showMobileSimulator: boolean;
  isCapturing: boolean;
  toast: Toast | null;
  activeSubTab: 'frameworks' | 'custom';
  captureMode: CaptureMode; // NEW: not persisted, defaults to 'single'
  breakpointSource: BreakpointSource; // NEW: not persisted, defaults to 'tailwind'
}

export interface SettingsStore {
  settings: Settings;
  hydration: {
    status: 'idle' | 'loading' | 'ready' | 'error';
    revision: number;
    error?: string;
  };
  initializeSettings: () => Promise<void>;
  updateSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  updateSettings: (updates: Partial<Settings>) => void;
  /** Restores preferences to defaults; keeps counters and prompt state. */
  resetSettings: () => void;
  applySettingsEnvelope: (envelope: { state: { settings: Settings }; revision: number }) => void;
  initializeEngagementPrompt: () => void;
  markEngagementDismissed: () => void;
  markRated: () => void;
  markStarred: () => void;
  getQualityPreset: () => ResolvedQualityPreset;
}

export interface PopupUIStore {
  ui: UIState;
  setActiveTab: (tab: UIState['activeTab']) => void;
  setActiveSubTab: (subTab: UIState['activeSubTab']) => void;
  setShowAdvanced: (show: boolean) => void;
  setShowMobileSimulator: (show: boolean) => void;
  setIsCapturing: (isCapturing: boolean) => void;
  setCaptureMode: (mode: CaptureMode) => void;
  setBreakpointSource: (source: BreakpointSource) => void;
  showToast: (message: string, variant?: ToastVariant, options?: { duration?: number }) => number;
  hideToast: (toastId?: number) => void;
  initializeCaptureState: () => Promise<void>;
}
