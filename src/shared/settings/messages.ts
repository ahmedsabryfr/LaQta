import type { Settings } from '@/types/settings';
import type { StoredSettingsEnvelope } from './schema';

export const SETTINGS_READ_MESSAGE = 'laqta-settings-read';
export const SETTINGS_MUTATE_MESSAGE = 'laqta-settings-mutate';

export type SettingsMutation =
  | { type: 'patch'; patch: Partial<Settings> }
  | { type: 'incrementScreenshotCount'; amount?: number }
  /** Restores preferences to defaults and keeps bookkeeping (see `resetSettingsToDefaults`). */
  | { type: 'reset' };

export interface SettingsReadRequest {
  type: typeof SETTINGS_READ_MESSAGE;
}

export interface SettingsMutationRequest {
  type: typeof SETTINGS_MUTATE_MESSAGE;
  mutationId: string;
  sourceId: string;
  mutation: SettingsMutation;
}

export interface SettingsResponse {
  ok: boolean;
  envelope?: StoredSettingsEnvelope;
  error?: string;
}

export const isSettingsMessage = (message: unknown): boolean => {
  const type = (message as { type?: unknown } | null)?.type;
  return type === SETTINGS_READ_MESSAGE || type === SETTINGS_MUTATE_MESSAGE;
};
