import { afterEach, describe, expect, it, vi } from 'vitest';
import { mutateSettings } from '@/background/settingsCoordinator';
import {
  defaultSettings,
  normalizeSettings,
  normalizeSettingsEnvelope,
  resetSettingsToDefaults,
} from '@/shared/settings/schema';
import { SETTINGS_STORAGE_KEY } from '@/shared/settings/storageKey';
import { isThemePreference, resolveTheme } from '@/shared/theme';
import {
  DEFAULT_ENGAGEMENT_PROMPT_STATE,
  DEFAULT_FRAME_EXPORT_SETTINGS,
  type Settings,
} from '@/types/settings';

describe('theme normalisation and migration', () => {
  it('defaults new users to the system theme', () => {
    expect(defaultSettings.theme).toBe('system');
    expect(normalizeSettings().theme).toBe('system');
    expect(normalizeSettings(null).theme).toBe('system');
  });

  it('turns a missing theme into system', () => {
    const withoutTheme: Partial<Settings> = { ...defaultSettings };
    delete withoutTheme.theme;
    expect(normalizeSettings(withoutTheme).theme).toBe('system');
    expect(normalizeSettings({ delayMs: 900 }).theme).toBe('system');
  });

  it('keeps an existing light or dark choice', () => {
    expect(normalizeSettings({ theme: 'light' }).theme).toBe('light');
    expect(normalizeSettings({ theme: 'dark' }).theme).toBe('dark');
    expect(normalizeSettings({ theme: 'system' }).theme).toBe('system');
  });

  it('migrates a stored envelope without losing the saved theme', () => {
    const envelope = normalizeSettingsEnvelope({
      state: { settings: { theme: 'dark', delayMs: 700 } },
      revision: 4,
    });
    expect(envelope.state.settings.theme).toBe('dark');
    expect(envelope.state.settings.delayMs).toBe(700);
  });

  it('falls back to system for an unknown theme value', () => {
    expect(normalizeSettings({ theme: 'sepia' as never }).theme).toBe('system');
  });
});

describe('resolveTheme', () => {
  it('returns an explicit light or dark choice regardless of the system', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('follows the system for system', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('treats a missing or unknown value as system', () => {
    expect(resolveTheme(undefined, true)).toBe('dark');
    expect(resolveTheme(undefined, false)).toBe('light');
    expect(resolveTheme('sepia', true)).toBe('dark');
  });

  it('validates theme choices', () => {
    expect(['light', 'dark', 'system'].every(isThemePreference)).toBe(true);
    expect(isThemePreference('auto')).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
  });
});

describe('reset settings', () => {
  const customised: Settings = {
    ...defaultSettings,
    delayMs: 1500,
    prefix: 'client',
    imageFormat: 'webp',
    theme: 'dark',
    enableBreakpointMode: true,
    singleCaptureDefaultAction: 'copy',
    screenshotCount: 42,
    hasSeenResizeInfo: true,
    engagementPrompt: {
      ...DEFAULT_ENGAGEMENT_PROMPT_STATE,
      installedAt: 1000,
      dismissCount: 2,
      hasStarred: true,
    },
    frameExportSettings: { ...DEFAULT_FRAME_EXPORT_SETTINGS, frameEnabled: false, padding: 8 },
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restores preferences and keeps bookkeeping', () => {
    const result = resetSettingsToDefaults(customised);
    expect(result.delayMs).toBe(defaultSettings.delayMs);
    expect(result.prefix).toBe('');
    expect(result.imageFormat).toBe('png');
    expect(result.theme).toBe('system');
    expect(result.enableBreakpointMode).toBe(false);
    expect(result.singleCaptureDefaultAction).toBeNull();
    expect(result.frameExportSettings).toEqual(DEFAULT_FRAME_EXPORT_SETTINGS);
    expect(result.screenshotCount).toBe(42);
    expect(result.hasSeenResizeInfo).toBe(true);
    expect(result.engagementPrompt).toEqual(customised.engagementPrompt);
  });

  it('is applied by the coordinator and bumps the revision', async () => {
    const store: Record<string, unknown> = {
      [SETTINGS_STORAGE_KEY]: { state: { settings: customised }, revision: 7, updatedAt: 1 },
    };
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (items: Record<string, unknown>) => {
            Object.assign(store, items);
          }),
        },
      },
    });

    const envelope = await mutateSettings({ type: 'reset' }, 'popup');
    expect(envelope.revision).toBe(8);
    expect(envelope.state.settings.delayMs).toBe(400);
    expect(envelope.state.settings.screenshotCount).toBe(42);
    expect(envelope.state.settings.engagementPrompt.installedAt).toBe(1000);
    expect(envelope.state.settings.hasSeenResizeInfo).toBe(true);
    expect(store[SETTINGS_STORAGE_KEY]).toEqual(envelope);
  });
});
