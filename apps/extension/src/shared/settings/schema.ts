import { isThemePreference } from '@/shared/theme';
import {
  DEFAULT_FRAME_EXPORT_SETTINGS,
  DEFAULT_ENGAGEMENT_PROMPT_STATE,
  migrateLegacyPromptState,
  normalizeEngagementPromptState,
  normalizeFrameExportSettings,
  type Settings,
} from '@/types/settings';

export interface StoredSettingsEnvelope {
  state: {
    settings: Settings;
  };
  version?: number;
  revision: number;
  updatedAt: number;
  updatedBy?: string;
}

type LegacySettings = Partial<Settings> & {
  enableKeyboardShortcut?: unknown;
  lastSingleAction?: unknown;
  lastSeenVersion?: unknown;
  /** Replaced by `engagementPrompt`; read once to migrate. */
  reviewPrompt?: unknown;
  starPrompt?: unknown;
};

export const defaultSettings: Settings = {
  delayMs: 400,
  prefix: '',
  imageFormat: 'png',
  qualityPreset: 'good',
  theme: 'system',
  enableKeyboardShortcuts: true,
  highQualityFullPage: true,
  singleCaptureDefaultAction: null,
  breakpoints: [
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ],
  screenshotCount: 0,
  hasSeenResizeInfo: false,
  enableBreakpointMode: false,
  frameExportSettings: DEFAULT_FRAME_EXPORT_SETTINGS,
  engagementPrompt: DEFAULT_ENGAGEMENT_PROMPT_STATE,
  checkForUpdates: true,
};

const IMAGE_FORMATS: ReadonlyArray<Settings['imageFormat']> = ['png', 'jpeg', 'webp'];
const QUALITY_PRESETS: ReadonlyArray<Settings['qualityPreset']> = ['standard', 'good', 'super'];

export const normalizeSettings = (value?: LegacySettings | null): Settings => {
  const raw = value || {};
  const {
    enableKeyboardShortcut: _legacyEnableKeyboardShortcut,
    lastSingleAction: _legacyLastSingleAction,
    lastSeenVersion: _legacyLastSeenVersion,
    reviewPrompt: legacyReviewPrompt,
    starPrompt: legacyStarPrompt,
    ...persistedSettings
  } = raw;
  const requestedPreset = (raw.qualityPreset as string) === '4k' ? 'super' : raw.qualityPreset;
  const qualityPreset = QUALITY_PRESETS.includes(requestedPreset as Settings['qualityPreset'])
    ? (requestedPreset as Settings['qualityPreset'])
    : defaultSettings.qualityPreset;
  const imageFormat = IMAGE_FORMATS.includes(raw.imageFormat as Settings['imageFormat'])
    ? (raw.imageFormat as Settings['imageFormat'])
    : defaultSettings.imageFormat;

  return {
    ...defaultSettings,
    ...persistedSettings,
    qualityPreset,
    imageFormat,
    // Existing `light`/`dark` choices are kept; a missing or unknown value follows the system.
    theme: isThemePreference(raw.theme) ? raw.theme : defaultSettings.theme,
    enableKeyboardShortcuts:
      typeof raw.enableKeyboardShortcuts === 'boolean'
        ? raw.enableKeyboardShortcuts
        : typeof raw.enableKeyboardShortcut === 'boolean'
          ? raw.enableKeyboardShortcut
          : defaultSettings.enableKeyboardShortcuts,
    singleCaptureDefaultAction: raw.singleCaptureDefaultAction ?? null,
    frameExportSettings: normalizeFrameExportSettings(raw.frameExportSettings || {}),
    engagementPrompt:
      raw.engagementPrompt === undefined
        ? migrateLegacyPromptState(legacyReviewPrompt, legacyStarPrompt)
        : normalizeEngagementPromptState(raw.engagementPrompt),
    checkForUpdates:
      typeof raw.checkForUpdates === 'boolean'
        ? raw.checkForUpdates
        : defaultSettings.checkForUpdates,
  };
};

export const normalizeSettingsEnvelope = (value: unknown): StoredSettingsEnvelope => {
  const raw = (value || {}) as {
    state?: { settings?: LegacySettings };
    version?: number;
    revision?: number;
    updatedAt?: number;
    updatedBy?: string;
  };

  return {
    state: {
      settings: normalizeSettings(raw.state?.settings),
    },
    version: raw.version,
    revision: Number.isFinite(raw.revision) ? Number(raw.revision) : 0,
    updatedAt: Number.isFinite(raw.updatedAt) ? Number(raw.updatedAt) : 0,
    updatedBy: raw.updatedBy,
  };
};

export const createInitialSettingsEnvelope = (): StoredSettingsEnvelope => ({
  state: { settings: defaultSettings },
  revision: 0,
  updatedAt: 0,
});

/**
 * Settings that are bookkeeping rather than preferences. A reset keeps them so it does not
 * re-show the first-run toast, restart the rating prompts or zero the capture counter.
 */
export const BOOKKEEPING_SETTING_KEYS = [
  'screenshotCount',
  'engagementPrompt',
  'hasSeenResizeInfo',
] as const satisfies ReadonlyArray<keyof Settings>;

/** Defaults for every user preference, keeping the bookkeeping fields of `current`. */
export const resetSettingsToDefaults = (current: Settings): Settings => {
  const next: Record<string, unknown> = { ...defaultSettings };
  for (const key of BOOKKEEPING_SETTING_KEYS) {
    next[key] = current[key];
  }
  return next as unknown as Settings;
};
