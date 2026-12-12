import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInitialSettingsEnvelope,
  defaultSettings,
  normalizeSettings,
  normalizeSettingsEnvelope,
} from '@/shared/settings/schema';
import { SETTINGS_STORAGE_KEY } from '@/shared/settings/storageKey';
import { applySettingsPatch, mutateSettings } from '@/background/settingsCoordinator';
import {
  DEFAULT_ENGAGEMENT_PROMPT_STATE,
  DEFAULT_FRAME_CUSTOM_BACKGROUND,
  DEFAULT_FRAME_EXPORT_SETTINGS,
  FRAME_BACKGROUND_PRESET_VALUES,
  FRAME_CUSTOM_SEED_MAX,
  normalizeFrameCustomBackground,
  normalizeFrameHexColor,
  normalizeFrameExportSettings,
  type FrameExportSettings,
} from '@/types/settings';
import type { Settings } from '@/types/settings';

describe('normalizeSettings', () => {
  it('returns defaults for empty input', () => {
    expect(normalizeSettings()).toEqual(
      expect.objectContaining({ imageFormat: 'png', qualityPreset: 'good', delayMs: 400 })
    );
    expect(normalizeSettings(null).breakpoints).toEqual(defaultSettings.breakpoints);
  });

  it('rejects unknown enum values and falls back to defaults', () => {
    const result = normalizeSettings({
      imageFormat: 'bmp' as never,
      qualityPreset: 'ultra' as never,
    });
    expect(result.imageFormat).toBe('png');
    expect(result.qualityPreset).toBe('good');
  });

  it('keeps valid enum values', () => {
    const result = normalizeSettings({ imageFormat: 'webp', qualityPreset: 'standard' });
    expect(result.imageFormat).toBe('webp');
    expect(result.qualityPreset).toBe('standard');
  });

  it('migrates the legacy 4k preset to super', () => {
    expect(normalizeSettings({ qualityPreset: '4k' as never }).qualityPreset).toBe('super');
  });

  it('migrates the legacy singular keyboard shortcut flag and drops legacy keys', () => {
    const result = normalizeSettings({ enableKeyboardShortcut: false } as never);
    expect(result.enableKeyboardShortcuts).toBe(false);
    expect(result).not.toHaveProperty('enableKeyboardShortcut');
    expect(
      normalizeSettings({ lastSingleAction: 'copy', lastSeenVersion: '1.0.0' } as never)
    ).not.toHaveProperty('lastSingleAction');
  });

  it('prefers the current keyboard shortcut flag over the legacy one', () => {
    const result = normalizeSettings({
      enableKeyboardShortcuts: true,
      enableKeyboardShortcut: false,
    } as never);
    expect(result.enableKeyboardShortcuts).toBe(true);
  });

  it('normalizes nested frame settings and the engagement prompt', () => {
    const result = normalizeSettings({
      frameExportSettings: { padding: 9999, urlMode: 'full' as never } as never,
      engagementPrompt: { hasRated: true, dismissCount: 2.7 } as never,
    });
    expect(result.frameExportSettings.urlMode).toBe('url');
    expect(result.frameExportSettings.padding).toBeLessThan(9999);
    expect(result.engagementPrompt).toEqual({
      installedAt: null,
      lastPromptedAt: null,
      dismissCount: 2,
      hasRated: true,
      hasStarred: false,
      completed: false,
    });
  });

  it('defaults the update check to on and keeps a stored choice', () => {
    expect(defaultSettings.checkForUpdates).toBe(true);
    expect(normalizeSettings().checkForUpdates).toBe(true);
    expect(normalizeSettings({ checkForUpdates: false }).checkForUpdates).toBe(false);
    expect(normalizeSettings({ checkForUpdates: 'no' as never }).checkForUpdates).toBe(true);
  });

  it('defaults the engagement prompt state and survives malformed values', () => {
    expect(normalizeSettings().engagementPrompt).toEqual(DEFAULT_ENGAGEMENT_PROMPT_STATE);
    expect(
      normalizeSettings({
        engagementPrompt: {
          installedAt: 'x',
          lastPromptedAt: Number.NaN,
          dismissCount: -4,
          hasStarred: 'yes',
        } as never,
      }).engagementPrompt
    ).toEqual(DEFAULT_ENGAGEMENT_PROMPT_STATE);
    expect(normalizeSettings({ engagementPrompt: 'nope' as never }).engagementPrompt).toEqual(
      DEFAULT_ENGAGEMENT_PROMPT_STATE
    );
  });

  describe('migration from reviewPrompt and starPrompt', () => {
    const DONE = { installedAt: 100, lastPromptedAt: 200, hasRated: false };

    it('keeps installedAt, hasRated, hasStarred and the latest lastPromptedAt', () => {
      const result = normalizeSettings({
        reviewPrompt: { installedAt: 100, lastPromptedAt: 200, hasRated: true },
        starPrompt: { lastPromptedAt: 300, hasStarred: true },
      } as never);
      expect(result.engagementPrompt).toEqual({
        installedAt: 100,
        lastPromptedAt: 300,
        dismissCount: 0,
        hasRated: true,
        hasStarred: true,
        completed: false,
      });
    });

    it('counts a dismissed rate prompt as one dismissal', () => {
      expect(normalizeSettings({ reviewPrompt: DONE } as never).engagementPrompt).toMatchObject({
        installedAt: 100,
        lastPromptedAt: 200,
        dismissCount: 1,
      });
    });

    it('counts a dismissed star prompt too, but not a rating or a star', () => {
      expect(
        normalizeSettings({
          reviewPrompt: DONE,
          starPrompt: { lastPromptedAt: 250, hasStarred: false },
        } as never).engagementPrompt
      ).toMatchObject({ dismissCount: 2, lastPromptedAt: 250 });
      expect(
        normalizeSettings({
          reviewPrompt: { ...DONE, hasRated: true },
          starPrompt: { lastPromptedAt: 250, hasStarred: true },
        } as never).engagementPrompt
      ).toMatchObject({ dismissCount: 0, hasRated: true, hasStarred: true });
    });

    it('leaves a rated user without the completed flag so they still get the star card', () => {
      const result = normalizeSettings({
        reviewPrompt: { installedAt: 1, lastPromptedAt: 2, hasRated: true },
      } as never);
      expect(result.engagementPrompt.completed).toBe(false);
      expect(result.engagementPrompt.hasStarred).toBe(false);
    });

    it('drops the legacy keys from the result', () => {
      const result = normalizeSettings({ reviewPrompt: DONE, starPrompt: {} } as never);
      expect(result).not.toHaveProperty('reviewPrompt');
      expect(result).not.toHaveProperty('starPrompt');
    });

    it('prefers an existing engagementPrompt over leftover legacy keys', () => {
      const result = normalizeSettings({
        engagementPrompt: { installedAt: 9, dismissCount: 1 },
        reviewPrompt: DONE,
      } as never);
      expect(result.engagementPrompt).toMatchObject({ installedAt: 9, dismissCount: 1 });
    });

    it('migrates through a stored envelope and is stable when migrated twice', () => {
      const first = normalizeSettingsEnvelope({
        state: { settings: { reviewPrompt: DONE, starPrompt: { hasStarred: true } } },
        revision: 3,
      });
      const second = normalizeSettingsEnvelope(first);
      expect(first.state.settings.engagementPrompt).toMatchObject({
        installedAt: 100,
        hasStarred: true,
        dismissCount: 1,
      });
      expect(second.state.settings.engagementPrompt).toEqual(first.state.settings.engagementPrompt);
    });
  });

  it('keeps a stored watermark opt-out permanent and drops the temporary-hide field', () => {
    const migrated = normalizeFrameExportSettings({
      watermarkEnabled: false,
      watermarkDisabledUntil: Date.now() + 60_000,
    } as Partial<FrameExportSettings>);
    expect(migrated.watermarkEnabled).toBe(false);
    expect('watermarkDisabledUntil' in migrated).toBe(false);
    expect(normalizeFrameExportSettings(migrated)).toEqual(migrated);
  });

  it('turns the watermark back on when a stored temporary hide has expired', () => {
    const migrated = normalizeFrameExportSettings({
      watermarkEnabled: false,
      watermarkDisabledUntil: Date.now() - 1000,
    } as Partial<FrameExportSettings>);
    expect(migrated.watermarkEnabled).toBe(true);
    expect('watermarkDisabledUntil' in migrated).toBe(false);
    expect(normalizeFrameExportSettings(migrated)).toEqual(migrated);
  });

  it('turns the watermark on when the stored value is missing or true', () => {
    expect(normalizeFrameExportSettings({}).watermarkEnabled).toBe(true);
    expect(normalizeFrameExportSettings(undefined).watermarkEnabled).toBe(true);
    expect(normalizeFrameExportSettings({ watermarkEnabled: true }).watermarkEnabled).toBe(true);
    expect(DEFAULT_FRAME_EXPORT_SETTINGS.watermarkEnabled).toBe(true);
  });

  it('stamps the current settings version', () => {
    expect(normalizeFrameExportSettings({})).toMatchObject({
      settingsVersion: DEFAULT_FRAME_EXPORT_SETTINGS.settingsVersion,
    });
  });
});

describe('frame settings version 5 migration', () => {
  // A version 4 user who never touched the frame: every field holds the old default.
  const v4Defaults = {
    settingsVersion: 4,
    frameEnabled: true,
    theme: 'dark',
    preset: 'social',
    backgroundPreset: 'midnight',
    paddingEnabled: true,
    padding: 40,
    urlMode: 'title',
    watermarkEnabled: true,
  } as const;

  it('ships version 5 defaults: dawn, 64 px, light inset window, watermark on', () => {
    expect(DEFAULT_FRAME_EXPORT_SETTINGS).toMatchObject({
      settingsVersion: 5,
      backgroundPreset: 'dawn',
      padding: 64,
      paddingEnabled: true,
      theme: 'light',
      windowStyle: 'inset',
      watermarkEnabled: true,
    });
    expect(normalizeFrameExportSettings(undefined)).toEqual(DEFAULT_FRAME_EXPORT_SETTINGS);
  });

  it.each([
    ['graphite', 'midnight'],
    ['midnight', 'midnight'],
    ['lagoon', 'lagoon'],
    ['aurora', 'aurora'],
    ['sunset', 'ember'],
    ['ember', 'ember'],
    ['meadow', 'lagoon'],
    ['blush', 'sorbet'],
  ] as const)('maps the version 4 background %s to %s', (from, to) => {
    const migrated = normalizeFrameExportSettings({
      ...v4Defaults,
      backgroundPreset: from as never,
    });
    expect(migrated.backgroundPreset).toBe(to);
    expect(FRAME_BACKGROUND_PRESET_VALUES).toContain(migrated.backgroundPreset);
  });

  it('gives a missing or unknown background the new default', () => {
    expect(normalizeFrameExportSettings({ settingsVersion: 4 }).backgroundPreset).toBe('dawn');
    expect(
      normalizeFrameExportSettings({ backgroundPreset: 'toString' as never }).backgroundPreset
    ).toBe('dawn');
    expect(
      normalizeFrameExportSettings({ backgroundPreset: 'bogus' as never }).backgroundPreset
    ).toBe('dawn');
  });

  it('keeps every current background as stored', () => {
    for (const id of FRAME_BACKGROUND_PRESET_VALUES) {
      expect(normalizeFrameExportSettings({ backgroundPreset: id }).backgroundPreset).toBe(id);
    }
  });

  it('gives only a missing padding the new 64 px default', () => {
    const withoutPadding: Partial<FrameExportSettings> = { ...v4Defaults };
    delete withoutPadding.padding;
    expect(normalizeFrameExportSettings(withoutPadding).padding).toBe(64);
    expect(
      normalizeFrameExportSettings({ ...v4Defaults, preset: 'minimal', padding: undefined }).padding
    ).toBe(64);
    expect(normalizeFrameExportSettings({ ...v4Defaults, padding: Number.NaN }).padding).toBe(64);
  });

  it('never rewrites a stored padding, including the old 40 px default', () => {
    for (const padding of [0, 24, 40, 96]) {
      expect(normalizeFrameExportSettings({ ...v4Defaults, padding }).padding).toBe(padding);
    }
    expect(
      normalizeFrameExportSettings({ ...v4Defaults, paddingEnabled: false }).paddingEnabled
    ).toBe(false);
    // still snapped and clamped as before
    expect(normalizeFrameExportSettings({ ...v4Defaults, padding: 42 }).padding).toBe(44);
    expect(normalizeFrameExportSettings({ ...v4Defaults, padding: 500 }).padding).toBe(96);
  });

  it('moves the uncontrollable version 4 window theme to the new light default', () => {
    expect(normalizeFrameExportSettings(v4Defaults).theme).toBe('light');
    expect(normalizeFrameExportSettings({ ...v4Defaults, settingsVersion: 3 }).theme).toBe('light');
  });

  it('keeps a version 5 window theme choice', () => {
    expect(normalizeFrameExportSettings({ settingsVersion: 5, theme: 'dark' }).theme).toBe('dark');
    expect(normalizeFrameExportSettings({ settingsVersion: 5, theme: 'light' }).theme).toBe(
      'light'
    );
    expect(
      normalizeFrameExportSettings({ settingsVersion: 5, theme: 'bogus' as never }).theme
    ).toBe('light');
  });

  it('adds the window style, defaulting to inset and keeping a stored choice', () => {
    expect(normalizeFrameExportSettings(v4Defaults).windowStyle).toBe('inset');
    expect(normalizeFrameExportSettings({ windowStyle: 'flat' }).windowStyle).toBe('flat');
    expect(normalizeFrameExportSettings({ windowStyle: 'bogus' as never }).windowStyle).toBe(
      'inset'
    );
  });

  it('keeps the other version 4 fields and stamps version 5', () => {
    const migrated = normalizeFrameExportSettings({
      ...v4Defaults,
      frameEnabled: false,
      urlMode: 'domain',
      watermarkEnabled: false,
    });
    expect(migrated).toMatchObject({
      settingsVersion: 5,
      frameEnabled: false,
      urlMode: 'domain',
      watermarkEnabled: false,
      preset: 'social',
    });
  });

  it('is stable when migrated twice', () => {
    const once = normalizeFrameExportSettings({
      ...v4Defaults,
      backgroundPreset: 'sunset' as never,
    });
    expect(normalizeFrameExportSettings(once)).toEqual(once);
    const dark = normalizeFrameExportSettings({ ...once, theme: 'dark' });
    expect(normalizeFrameExportSettings(dark).theme).toBe('dark');
  });

  it('migrates frame settings nested in the stored settings', () => {
    const result = normalizeSettings({ frameExportSettings: v4Defaults as never });
    expect(result.frameExportSettings).toMatchObject({
      settingsVersion: 5,
      backgroundPreset: 'midnight',
      padding: 40,
      theme: 'light',
      windowStyle: 'inset',
    });
  });
});

describe('frame custom background', () => {
  it('defaults to three colour stops and seed 1, with a preset selected', () => {
    const d = normalizeFrameExportSettings(undefined);
    expect(d.backgroundPreset).toBe('dawn');
    expect(d.customBackground).toEqual(DEFAULT_FRAME_CUSTOM_BACKGROUND);
    expect(d.customBackground).not.toBe(DEFAULT_FRAME_CUSTOM_BACKGROUND);
  });

  it('gives version 4 settings the default custom colours', () => {
    const migrated = normalizeFrameExportSettings({
      settingsVersion: 4,
      backgroundPreset: 'midnight',
    });
    expect(migrated.customBackground).toEqual(DEFAULT_FRAME_CUSTOM_BACKGROUND);
    expect(migrated.backgroundPreset).toBe('midnight');
  });

  it('keeps a valid custom selection, normalising the hex', () => {
    const migrated = normalizeFrameExportSettings({
      backgroundPreset: 'custom',
      customBackground: { colors: ['#ABC', 'ff7eb6', ' #7AA7FF '], seed: 12 },
    });
    expect(migrated.backgroundPreset).toBe('custom');
    expect(migrated.customBackground).toEqual({
      colors: ['#aabbcc', '#ff7eb6', '#7aa7ff'],
      seed: 12,
    });
  });

  it('keeps the custom colours while a preset is selected', () => {
    const custom = { colors: ['#123456', '#abcdef'], seed: 99 };
    const onPreset = normalizeFrameExportSettings({
      backgroundPreset: 'sage',
      customBackground: custom,
    });
    expect(onPreset.backgroundPreset).toBe('sage');
    expect(onPreset.customBackground).toEqual(custom);
    const back = normalizeFrameExportSettings({ ...onPreset, backgroundPreset: 'custom' });
    expect(back.backgroundPreset).toBe('custom');
    expect(back.customBackground).toEqual(custom);
  });

  it.each([
    ['no colours', { colors: [], seed: 1 }],
    ['five colours', { colors: ['#111111', '#222222', '#333333', '#444444', '#555555'], seed: 1 }],
    ['a named colour', { colors: ['#111111', 'red'], seed: 1 }],
    ['an rgba hex', { colors: ['#11223344'], seed: 1 }],
    ['a css function', { colors: ['rgb(1, 2, 3)'], seed: 1 }],
    ['a number', { colors: [0x112233], seed: 1 }],
    ['colours not in an array', { colors: '#112233', seed: 1 }],
    ['missing colours', { seed: 1 }],
    ['nothing', undefined],
    ['a string', 'custom'],
  ])('falls back to dawn and the default colours with %s', (_name, customBackground) => {
    const migrated = normalizeFrameExportSettings({
      backgroundPreset: 'custom',
      customBackground: customBackground as never,
    });
    expect(migrated.backgroundPreset).toBe('dawn');
    expect(migrated.customBackground).toEqual(DEFAULT_FRAME_CUSTOM_BACKGROUND);
  });

  it('accepts 1 to 4 stops', () => {
    for (const n of [1, 2, 3, 4]) {
      const colors = ['#111111', '#222222', '#333333', '#444444'].slice(0, n);
      const migrated = normalizeFrameExportSettings({
        backgroundPreset: 'custom',
        customBackground: { colors, seed: 1 },
      });
      expect(migrated.backgroundPreset).toBe('custom');
      expect(migrated.customBackground.colors).toEqual(colors);
    }
  });

  it.each([
    [-5, 0],
    [3.6, 4],
    [1e12, FRAME_CUSTOM_SEED_MAX],
    [Number.NaN, 1],
    ['7', 1],
    [undefined, 1],
  ])('clamps the seed %s to %s', (seed, expected) => {
    const migrated = normalizeFrameExportSettings({
      backgroundPreset: 'custom',
      customBackground: { colors: ['#112233'], seed: seed as never },
    });
    expect(migrated.backgroundPreset).toBe('custom');
    expect(migrated.customBackground.seed).toBe(expected);
  });

  it('checks the pure helpers', () => {
    expect(normalizeFrameHexColor('#FfF')).toBe('#ffffff');
    expect(normalizeFrameHexColor('#12345')).toBeNull();
    expect(normalizeFrameCustomBackground({ colors: ['#000000'], seed: 2 })).toEqual({
      colors: ['#000000'],
      seed: 2,
    });
    expect(normalizeFrameCustomBackground(null)).toBeNull();
  });

  it('is stable when normalised twice', () => {
    const once = normalizeFrameExportSettings({
      backgroundPreset: 'custom',
      customBackground: { colors: ['#ABC', '#def'], seed: 5.4 },
    });
    expect(normalizeFrameExportSettings(once)).toEqual(once);
  });
});

describe('normalizeSettingsEnvelope', () => {
  it('fills missing envelope fields', () => {
    const envelope = normalizeSettingsEnvelope(undefined);
    expect(envelope.revision).toBe(0);
    expect(envelope.updatedAt).toBe(0);
    expect(envelope.state.settings).toEqual(normalizeSettings());
  });

  it('keeps valid numeric fields and drops invalid ones', () => {
    const envelope = normalizeSettingsEnvelope({
      state: { settings: { delayMs: 900 } },
      revision: 7,
      updatedAt: 'nope',
      updatedBy: 'popup',
      version: 2,
    });
    expect(envelope.state.settings.delayMs).toBe(900);
    expect(envelope.revision).toBe(7);
    expect(envelope.updatedAt).toBe(0);
    expect(envelope.updatedBy).toBe('popup');
    expect(envelope.version).toBe(2);
  });

  it('creates a pristine initial envelope', () => {
    expect(createInitialSettingsEnvelope()).toEqual({
      state: { settings: defaultSettings },
      revision: 0,
      updatedAt: 0,
    });
  });
});

describe('applySettingsPatch', () => {
  const base: Settings = normalizeSettings({
    screenshotCount: 5,
    frameExportSettings: {
      ...DEFAULT_FRAME_EXPORT_SETTINGS,
      padding: 40,
      frameEnabled: true,
    },
  });

  it('deep-merges nested settings objects so siblings survive', () => {
    const next = applySettingsPatch(base, {
      frameExportSettings: { padding: 12 } as Settings['frameExportSettings'],
    });
    expect(next.frameExportSettings.padding).toBe(12);
    expect(next.frameExportSettings.frameEnabled).toBe(true);
    expect(next.frameExportSettings.theme).toBe(base.frameExportSettings.theme);

    const reviewed = applySettingsPatch(base, {
      engagementPrompt: { hasRated: true } as Settings['engagementPrompt'],
    });
    expect(reviewed.engagementPrompt).toEqual({ ...base.engagementPrompt, hasRated: true });
  });

  it('replaces arrays and primitives instead of merging them', () => {
    const next = applySettingsPatch(base, {
      breakpoints: [{ width: 320, height: 568 }],
      delayMs: 1000,
    });
    expect(next.breakpoints).toEqual([{ width: 320, height: 568 }]);
    expect(next.delayMs).toBe(1000);
  });

  it('ignores screenshotCount in patches', () => {
    expect(applySettingsPatch(base, { screenshotCount: 9999 }).screenshotCount).toBe(5);
  });

  it('does not mutate the current settings', () => {
    const snapshot = JSON.parse(JSON.stringify(base));
    applySettingsPatch(base, {
      delayMs: 1,
      frameExportSettings: { padding: 1 } as Settings['frameExportSettings'],
    });
    expect(JSON.parse(JSON.stringify(base))).toEqual(snapshot);
  });

  it('allows an explicit null for nullable settings', () => {
    const withAction = applySettingsPatch(base, { singleCaptureDefaultAction: 'copy' });
    expect(withAction.singleCaptureDefaultAction).toBe('copy');
    expect(
      applySettingsPatch(withAction, { singleCaptureDefaultAction: null })
        .singleCaptureDefaultAction
    ).toBeNull();
  });
});

describe('mutateSettings', () => {
  let store: Record<string, unknown>;

  beforeEach(() => {
    store = {};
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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('patches, normalizes and bumps the revision', async () => {
    const first = await mutateSettings({ type: 'patch', patch: { imageFormat: 'webp' } }, 'popup');
    expect(first.revision).toBe(1);
    expect(first.updatedBy).toBe('popup');
    expect(first.state.settings.imageFormat).toBe('webp');

    const second = await mutateSettings({
      type: 'patch',
      patch: { imageFormat: 'nope' as never, screenshotCount: 50 },
    });
    expect(second.revision).toBe(2);
    expect(second.state.settings.imageFormat).toBe('png');
    expect(second.state.settings.screenshotCount).toBe(0);
    expect(store[SETTINGS_STORAGE_KEY]).toEqual(second);
  });

  it('increments the screenshot counter, serializing concurrent writes', async () => {
    await Promise.all([
      mutateSettings({ type: 'incrementScreenshotCount' }),
      mutateSettings({ type: 'incrementScreenshotCount', amount: 3 }),
      mutateSettings({ type: 'incrementScreenshotCount' }),
    ]);
    const envelope = normalizeSettingsEnvelope(store[SETTINGS_STORAGE_KEY]);
    expect(envelope.state.settings.screenshotCount).toBe(5);
    expect(envelope.revision).toBe(3);
  });
});
