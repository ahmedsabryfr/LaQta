import {
  SETTINGS_MUTATE_MESSAGE,
  SETTINGS_READ_MESSAGE,
  type SettingsMutation,
  type SettingsMutationRequest,
  type SettingsResponse,
} from '@/shared/settings/messages';
import {
  normalizeSettings,
  resetSettingsToDefaults,
  type StoredSettingsEnvelope,
} from '@/shared/settings/schema';
import { readSettingsEnvelope, writeSettingsEnvelope } from '@/shared/settings/storage';
import { isExtensionPageSender } from './senderGuard';
import { safeSendResponse } from '@/shared/messaging';
import type { Settings } from '@/types/settings';

let writeQueue: Promise<unknown> = Promise.resolve();

const enqueueSettingsWrite = <T>(operation: () => Promise<T>): Promise<T> => {
  const next = writeQueue.then(operation, operation);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Nested settings objects (frameExportSettings, engagementPrompt) are merged one level
// deep so a partial patch cannot wipe sibling fields. Arrays and primitives replace.
export const applySettingsPatch = (current: Settings, patch: Partial<Settings>): Settings => {
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    // The counter is owned by the background; patches from UI contexts may not set it.
    if (key === 'screenshotCount') continue;
    const existing = next[key];
    next[key] =
      isPlainObject(existing) && isPlainObject(value)
        ? { ...(existing as Record<string, unknown>), ...(value as Record<string, unknown>) }
        : value;
  }
  return next as unknown as Settings;
};

export const mutateSettings = (
  mutation: SettingsMutation,
  updatedBy = 'background'
): Promise<StoredSettingsEnvelope> =>
  enqueueSettingsWrite(async () => {
    const current = await readSettingsEnvelope();
    const currentSettings = current.state.settings;
    const nextSettings =
      mutation.type === 'incrementScreenshotCount'
        ? {
            ...currentSettings,
            screenshotCount: currentSettings.screenshotCount + (mutation.amount ?? 1),
          }
        : mutation.type === 'reset'
          ? resetSettingsToDefaults(currentSettings)
          : applySettingsPatch(currentSettings, mutation.patch);

    const next: StoredSettingsEnvelope = {
      state: { settings: normalizeSettings(nextSettings) },
      version: current.version,
      revision: current.revision + 1,
      updatedAt: Date.now(),
      updatedBy,
    };
    await writeSettingsEnvelope(next);
    return next;
  });

export const registerSettingsCoordinator = (): void => {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== SETTINGS_READ_MESSAGE && message?.type !== SETTINGS_MUTATE_MESSAGE) {
      return false;
    }

    // Reads stay open to any of our contexts; mutations are limited to extension pages so a
    // content script (which runs next to page scripts) cannot rewrite settings.
    if (message.type === SETTINGS_MUTATE_MESSAGE && !isExtensionPageSender(sender)) {
      console.warn('Rejected settings mutation from untrusted sender:', sender.url);
      safeSendResponse<SettingsResponse>(sendResponse, {
        ok: false,
        error: 'Untrusted message sender',
      });
      return false;
    }

    (async () => {
      if (message.type === SETTINGS_READ_MESSAGE) {
        const envelope = await readSettingsEnvelope();
        safeSendResponse<SettingsResponse>(sendResponse, { ok: true, envelope });
        return;
      }

      const request = message as SettingsMutationRequest;
      const envelope = await mutateSettings(request.mutation, request.sourceId);
      safeSendResponse<SettingsResponse>(sendResponse, { ok: true, envelope });
    })().catch((error) => {
      safeSendResponse<SettingsResponse>(sendResponse, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    });

    return true;
  });
};
