// Popup actions that capture a user-picked element, region or section, or the mobile simulator terminal.
import { BackgroundMessageType } from '@/shared/messageTypes';
import { sendRuntimeMessageWithTimeout } from '@/shared/messaging';
import type { OutputAction } from '@/types/common';
import type { MessageResponse } from '@/types/messages';
import { isEffectiveBreakpointMode } from '@/pages/popup/lib/modeUtils';
import type { CaptureContext } from './captureContext';
import { FULL_PAGE_TIMEOUT_MS, SELECTION_TIMEOUT_MS } from './captureContext';

export const createSelectionCaptureActions = ({
  settings,
  getQualityPreset,
  ui,
  showToast,
  reportError,
}: CaptureContext) => {
  const handleElementCapture = async () => {
    const isBatchMode = isEffectiveBreakpointMode(settings, ui);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const format = settings.imageFormat;
    const { qualityPreset, imageQuality } = getQualityPreset();

    try {
      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.CaptureElement,
          tabId: tab.id,
          options: {
            imageFormat: format,
            imageQuality,
            qualityPreset,
            notifyOnError: true,
            allowEditInSelection: !isBatchMode,
          },
        },
        { timeoutMs: SELECTION_TIMEOUT_MS, source: 'ui' }
      );
      if (!response?.ok) {
        reportError(response?.error, 'Element capture failed.', 'CAPTURE_FAILED');
        return;
      }
      window.close();
    } catch (error) {
      reportError(error, 'Element capture failed.', 'CAPTURE_FAILED');
    }
  };

  const handleRegionCapture = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;

    try {
      const format = settings.imageFormat;
      const { qualityPreset, imageQuality } = getQualityPreset();
      const resp = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.CaptureRegion,
          tabId: tab.id,
          options: {
            imageFormat: format,
            imageQuality,
            qualityPreset,
            notifyOnError: true,
          },
        },
        { timeoutMs: SELECTION_TIMEOUT_MS, source: 'ui' }
      );
      if (!resp?.ok) {
        reportError(resp?.error, 'Region capture failed.', 'CAPTURE_FAILED');
        return;
      }
      window.close();
    } catch (e) {
      console.error('Region capture error:', e);
      reportError(e, 'Region capture failed.', 'CAPTURE_FAILED');
    }
  };

  // Section Capture: Prompts user to select a section, then captures it across all breakpoints.
  // Dormant: no popup button calls this; kept on purpose for a possible future feature.
  // See docs/architecture/messages.md#dormant-features.
  const handleSectionCapture = async () => {
    try {
      if (settings.breakpoints.length === 0) {
        showToast('Select at least one breakpoint first', 'warning');
        return;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;

      const format = settings.imageFormat;
      const { qualityPreset, imageQuality } = getQualityPreset();
      const options = {
        breakpoints: settings.breakpoints,
        delayMs: settings.delayMs,
        qualityPreset,
        imageFormat: format,
        imageQuality,
        prefix: settings.prefix,
        outputAction: 'download' as OutputAction,
      };

      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.SelectAndCaptureSection,
          tabId: tab.id,
          options: { ...options, notifyOnError: true },
        },
        { timeoutMs: SELECTION_TIMEOUT_MS, source: 'ui' }
      );

      if (!response?.ok) {
        reportError(response?.error, 'Section capture failed.', 'CAPTURE_FAILED');
        return;
      }

      window.close();
    } catch (error) {
      console.error('Section capture error:', error);
      reportError(error, 'Section capture failed.', 'CAPTURE_FAILED');
    }
  };

  const handleMobileSimulatorCapture = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id == null) return;

      // Get terminal element dimensions
      const result = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const terminal = document.querySelector('.terminal');
          if (!terminal) {
            return { error: 'Terminal element not found' };
          }

          const rect = terminal.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) {
            return { error: 'Terminal element has no dimensions' };
          }

          return {
            success: true,
            x: Math.round(rect.left + window.scrollX),
            y: Math.round(rect.top + window.scrollY),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          };
        },
      });

      if (!result || !result[0] || !result[0].result) {
        showToast('Failed to get terminal element information', 'error');
        return;
      }

      const terminalInfo = result[0].result;
      if (terminalInfo.error) {
        showToast(terminalInfo.error, 'error');
        return;
      }

      const format = settings.imageFormat;
      const { qualityPreset, imageQuality } = getQualityPreset();

      // Use CAPTURE_REGION_SELECT with preselected coordinates (auto capture)
      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.CaptureRegion,
          tabId: tab.id,
          options: {
            imageFormat: format,
            imageQuality,
            qualityPreset,
            preselectedRegion: {
              x: terminalInfo.x,
              y: terminalInfo.y,
              width: terminalInfo.width,
              height: terminalInfo.height,
            },
            autoAction: 'download',
            delayMs: settings.delayMs,
            prefix: settings.prefix,
            notifyOnError: true,
          },
        },
        { timeoutMs: FULL_PAGE_TIMEOUT_MS, source: 'ui' }
      );

      if (response && response.ok) {
        setTimeout(() => window.close(), 1000);
      } else {
        reportError(response?.error, 'Terminal capture failed.', 'CAPTURE_FAILED');
      }
    } catch (error) {
      console.error('Error capturing terminal:', error);
      reportError(error, 'Terminal capture failed.', 'CAPTURE_FAILED');
    }
  };

  return {
    handleElementCapture,
    handleRegionCapture,
    handleSectionCapture,
    handleMobileSimulatorCapture,
  };
};
