import { create } from 'zustand';
import { resolveQualityPreset } from '@/shared/quality';
import {
  SETTINGS_READ_MESSAGE,
  SETTINGS_MUTATE_MESSAGE,
  type SettingsMutation,
  type SettingsResponse,
} from '@/shared/settings/messages';
import {
  BOOKKEEPING_SETTING_KEYS,
  defaultSettings,
  resetSettingsToDefaults,
  type StoredSettingsEnvelope,
} from '@/shared/settings/schema';
import { subscribeToSettingsEnvelope } from '@/shared/settings/storage';
import { sendRuntimeMessageWithTimeout } from '@/shared/messaging';
import type { Settings, SettingsStore } from '@/types/settings';
import useUIStore from './uiStore';

const SOURCE_ID = `popup_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

let subscriptionCleanup: (() => void) | null = null;
let initializePromise: Promise<void> | null = null;
let authoritativeEnvelope: StoredSettingsEnvelope = {
  state: { settings: defaultSettings },
  revision: -1,
  updatedAt: 0,
};
let mutationSequence = 0;
let pendingMutations: Array<{
  id: string;
  sequence: number;
  patch: Partial<Settings>;
}> = [];

const applyPendingPatches = (settings: Settings): Settings =>
  pendingMutations
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .reduce((next, pending) => ({ ...next, ...pending.patch }), settings);

const sendMutation = async (
  mutation: SettingsMutation,
  mutationId: string
): Promise<StoredSettingsEnvelope | null> => {
  try {
    const response = await sendRuntimeMessageWithTimeout<SettingsResponse>(
      {
        type: SETTINGS_MUTATE_MESSAGE,
        mutationId,
        sourceId: SOURCE_ID,
        mutation,
      },
      { timeoutMs: 10000, source: 'ui' }
    );

    if (response?.ok && response.envelope) {
      return response.envelope;
    }

    console.error('Settings mutation failed:', response?.error);
    useUIStore.getState().showToast('Failed to save settings', 'error');
    return null;
  } catch (error) {
    console.error('Settings mutation failed:', error);
    useUIStore.getState().showToast('Failed to save settings', 'error');
    return null;
  }
};

const useSettingsStore = create<SettingsStore>()((set, get) => ({
  settings: defaultSettings,

  hydration: {
    status: 'idle',
    revision: -1,
  },

  initializeSettings: async () => {
    if (get().hydration.status === 'ready' || get().hydration.status === 'loading') {
      if (initializePromise) return initializePromise;
    }

    set((state) => ({
      hydration: { ...state.hydration, status: 'loading' },
    }));

    initializePromise = (async () => {
      try {
        const response = await sendRuntimeMessageWithTimeout<SettingsResponse>(
          { type: SETTINGS_READ_MESSAGE },
          { timeoutMs: 10000, source: 'ui' }
        );

        if (response?.ok && response.envelope) {
          get().applySettingsEnvelope(response.envelope);
        } else {
          set((state) => ({
            hydration: { ...state.hydration, status: 'error', error: response?.error },
          }));
        }

        if (!subscriptionCleanup) {
          subscriptionCleanup = subscribeToSettingsEnvelope((envelope) => {
            get().applySettingsEnvelope(envelope);
          });
        }
      } catch (error) {
        console.error('Failed to initialize settings:', error);
        set((state) => ({
          hydration: {
            ...state.hydration,
            status: 'error',
            error: error instanceof Error ? error.message : String(error),
          },
        }));
      }
    })();

    return initializePromise;
  },

  applySettingsEnvelope: (envelope) => {
    const current = get().hydration;
    if (current.status === 'ready' && envelope.revision < current.revision) {
      return;
    }

    if (envelope.revision >= authoritativeEnvelope.revision) {
      authoritativeEnvelope = { ...authoritativeEnvelope, ...envelope };
    }

    set({
      settings: applyPendingPatches(authoritativeEnvelope.state.settings),
      hydration: {
        status: 'ready',
        revision: Math.max(current.revision, envelope.revision),
      },
    });
  },

  updateSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => {
    get().updateSettings({ [key]: value } as Partial<Settings>);
  },

  updateSettings: (updates: Partial<Settings>) => {
    const mutationId = `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    pendingMutations.push({ id: mutationId, sequence: ++mutationSequence, patch: updates });
    set((state) => ({
      settings: { ...state.settings, ...updates },
    }));

    void sendMutation({ type: 'patch', patch: updates }, mutationId).then((envelope) => {
      pendingMutations = pendingMutations.filter((pending) => pending.id !== mutationId);
      if (envelope) {
        get().applySettingsEnvelope(envelope);
      } else {
        set({ settings: applyPendingPatches(authoritativeEnvelope.state.settings) });
      }
    });
  },

  resetSettings: () => {
    const mutationId = `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    const next: Partial<Settings> = resetSettingsToDefaults(get().settings);
    // The pending patch must not carry the kept fields, or it would shadow newer values
    // (for example a screenshot count the background bumps while the reset is in flight).
    for (const key of BOOKKEEPING_SETTING_KEYS) delete next[key];
    pendingMutations.push({ id: mutationId, sequence: ++mutationSequence, patch: next });
    set((state) => ({ settings: { ...state.settings, ...next } }));

    void sendMutation({ type: 'reset' }, mutationId).then((envelope) => {
      pendingMutations = pendingMutations.filter((pending) => pending.id !== mutationId);
      if (envelope) {
        get().applySettingsEnvelope(envelope);
      } else {
        set({ settings: applyPendingPatches(authoritativeEnvelope.state.settings) });
      }
    });
  },

  initializeEngagementPrompt: () => {
    const { engagementPrompt } = get().settings;
    if (engagementPrompt.installedAt !== null) return;

    get().updateSettings({ engagementPrompt: { ...engagementPrompt, installedAt: Date.now() } });
  },

  markEngagementDismissed: () => {
    const { engagementPrompt } = get().settings;
    get().updateSettings({
      engagementPrompt: {
        ...engagementPrompt,
        lastPromptedAt: Date.now(),
        dismissCount: engagementPrompt.dismissCount + 1,
      },
    });
  },

  markRated: () => {
    get().updateSettings({
      engagementPrompt: {
        ...get().settings.engagementPrompt,
        hasRated: true,
        completed: true,
        lastPromptedAt: Date.now(),
      },
    });
  },

  markStarred: () => {
    get().updateSettings({
      engagementPrompt: {
        ...get().settings.engagementPrompt,
        hasStarred: true,
        completed: true,
        lastPromptedAt: Date.now(),
      },
    });
  },

  getQualityPreset: () => {
    const { qualityPreset } = get().settings;
    return resolveQualityPreset(qualityPreset);
  },
}));

export default useSettingsStore;
