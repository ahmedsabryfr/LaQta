import { BackgroundMessageType } from '@/shared/messageTypes';
import { captureCurrentViewport } from './flows/viewport';
import { captureWhateverSequence } from './flows/fullPage';
import { captureFullPageNativeAndDownload } from './nativeFullPageCapture';
import { showToastOnPage } from './notifications';
import { withCancellation } from './operations';
import { triggerElementCapture, triggerRegionCapture } from './shortcutCaptures';
import { incrementScreenshotCount } from './storage';
import { resolveQualityPreset, type SupportedQualityPreset } from '@/shared/quality';
import { readSettingsEnvelope } from '@/shared/settings/storage';
import { toErrorPayload } from '@/errors/laqtaErrors';
import type { MessageResponse } from '@/types/messages';
import type { OutputAction } from '@/types/common';

const getFullPageWarningMessage = (warning: {
  estimatedMegapixels: number;
  estimatedWidth: number;
  estimatedHeight: number;
}) =>
  `Full-page capture is too large (${warning.estimatedWidth}x${warning.estimatedHeight}, ${warning.estimatedMegapixels} MP).`;

export const isKeyboardShortcutsEnabled = async (): Promise<boolean> => {
  try {
    const envelope = await readSettingsEnvelope();
    return envelope.state.settings.enableKeyboardShortcuts;
  } catch (error) {
    console.error('Failed to get keyboard shortcut setting:', error);
    return true;
  }
};

interface ShortcutSettingsSnapshot {
  imageFormat: 'png' | 'jpeg' | 'webp';
  qualityPreset: SupportedQualityPreset;
  delayMs: number;
  prefix: string;
  highQualityFullPage: boolean;
  singleCaptureDefaultAction: OutputAction | null;
}

const getShortcutSettings = async (): Promise<ShortcutSettingsSnapshot> => {
  const { state } = await readSettingsEnvelope();
  const settings = state.settings;

  return {
    imageFormat: settings.imageFormat,
    qualityPreset: settings.qualityPreset,
    delayMs: settings.delayMs,
    prefix: settings.prefix,
    highQualityFullPage: settings.highQualityFullPage,
    singleCaptureDefaultAction: settings.singleCaptureDefaultAction ?? null,
  };
};

const CAPTURE_COMMANDS: ReadonlySet<string> = new Set([
  'region-screenshot',
  'viewport-screenshot',
  'element-screenshot',
  'fullpage-screenshot',
]);

export const registerCommandHandlers = (): void => {
  chrome.commands.onCommand.addListener(async (command, invokedTab) => {
    if (!CAPTURE_COMMANDS.has(command)) return;

    let failedTabId: number | undefined;
    try {
      // Chrome hands over the tab the key was pressed on, which is also the one that just got
      // the activeTab grant. Fall back to a query only if it is missing.
      const tab = invokedTab?.id
        ? invokedTab
        : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
      if (!tab?.id) {
        console.warn(`Shortcut "${command}" ignored: no active tab.`);
        return;
      }
      failedTabId = tab.id;
      const activeTabId = tab.id;

      const isEnabled = await isKeyboardShortcutsEnabled();
      if (!isEnabled) {
        // Chrome swallowed the key, so say why nothing happens.
        await showToastOnPage(tab.id, {
          message: 'LaQta keyboard shortcuts are turned off. Turn them on in LaQta settings.',
          variant: 'info',
          duration: 4000,
        });
        return;
      }

      const settings = await getShortcutSettings();
      const format = settings.imageFormat;
      const delayMs = settings.delayMs;
      const qualityPreset = settings.qualityPreset;
      const qualitySettings = resolveQualityPreset(qualityPreset);
      const outputAction = settings.singleCaptureDefaultAction || 'download';

      let response: MessageResponse | undefined;

      if (command === 'region-screenshot') {
        response = await triggerRegionCapture(tab.id, {
          imageFormat: format,
          imageQuality: qualitySettings.imageQuality,
          qualityPreset: qualitySettings.qualityPreset,
          delayMs,
        });
      } else if (command === 'viewport-screenshot') {
        await withCancellation(activeTabId, BackgroundMessageType.CaptureViewport, async () =>
          captureCurrentViewport(activeTabId, {
            imageFormat: format,
            imageQuality: qualitySettings.imageQuality,
            qualityPreset: qualitySettings.qualityPreset,
            delayMs,
            prefix: settings.prefix,
            outputAction,
          })
        );
        await incrementScreenshotCount();
        response = { ok: true };
      } else if (command === 'element-screenshot') {
        response = await triggerElementCapture(tab.id, {
          imageFormat: format,
          imageQuality: qualitySettings.imageQuality,
          qualityPreset: qualitySettings.qualityPreset,
          allowEditInSelection: true,
        });
      } else if (command === 'fullpage-screenshot') {
        let result;
        if (settings.highQualityFullPage) {
          result = await withCancellation(
            activeTabId,
            BackgroundMessageType.CaptureFullPageSequential,
            async () =>
              captureWhateverSequence(activeTabId, {
                imageFormat: format,
                imageQuality: qualitySettings.imageQuality,
                qualityPreset: qualitySettings.qualityPreset,
                delayMs: Math.max(500, delayMs),
                prefix: settings.prefix,
                outputAction,
                forceProceed: true,
              })
          );
        } else {
          result = await withCancellation(
            activeTabId,
            BackgroundMessageType.CaptureFullPageNative,
            async () =>
              captureFullPageNativeAndDownload(activeTabId, {
                delayMs: Math.max(500, delayMs),
                qualityPreset: qualitySettings.qualityPreset,
                imageFormat: format,
                imageQuality: qualitySettings.imageQuality,
                prefix: settings.prefix,
                outputAction,
              })
          );
        }

        if (result && typeof result === 'object' && 'warning' in result) {
          await showToastOnPage(tab.id, {
            message: getFullPageWarningMessage(result.warning),
            variant: 'warning',
            duration: 4000,
          });
          response = { ok: true, result };
        } else {
          await incrementScreenshotCount();
          response = { ok: true };
        }
      } else {
        return;
      }

      if (!response?.ok) {
        const payload = toErrorPayload(response?.error, 'background', {
          code: 'CAPTURE_FAILED',
          userMessage: 'Shortcut capture failed.',
          severity: 'error',
        });
        console.error('Shortcut capture failed:', payload.technicalMessage || payload.userMessage);
      }
    } catch (error) {
      console.error('Keyboard shortcut error:', error);
      if (failedTabId) {
        const payload = toErrorPayload(error, 'background', {
          code: 'CAPTURE_FAILED',
          userMessage: 'Shortcut capture failed.',
          severity: 'error',
        });
        await showToastOnPage(failedTabId, {
          message: payload.userMessage,
          variant:
            payload.severity === 'warning'
              ? 'warning'
              : payload.severity === 'info'
                ? 'info'
                : 'error',
          duration: 4000,
        });
      }
    }
  });
};
