// Popup capture hook: composes the capture action groups under hooks/capture with shared error reporting.
import { BackgroundMessageType } from '@/shared/messageTypes';
import { useCallback } from 'react';
import useSettingsStore from '../../../store/settingsStore';
import useUIStore from '../../../store/uiStore';
import { toErrorPayload } from '@/errors/laqtaErrors';
import { sendRuntimeMessageWithTimeout } from '@/shared/messaging';
import type { ErrorSeverity, LaqtaErrorCode } from '@/types/errors';
import type { MessageResponse } from '@/types/messages';
import { QUICK_TIMEOUT_MS, type CaptureContext } from './capture/captureContext';
import { createBreakpointCaptureActions } from './capture/createBreakpointCaptureActions';
import { createFullPageCaptureActions } from './capture/createFullPageCaptureActions';
import { createScrollActions } from './capture/createScrollActions';
import { createSelectionCaptureActions } from './capture/createSelectionCaptureActions';

const mapSeverityToVariant = (severity?: ErrorSeverity) => {
  if (severity === 'warning') return 'warning';
  if (severity === 'info') return 'info';
  return 'error';
};

export const useCaptureActions = () => {
  const { settings, getQualityPreset } = useSettingsStore();
  const { ui, setIsCapturing, showToast } = useUIStore();

  // Memoized so cancelOperation keeps a stable identity (App subscribes to it in an effect).
  const reportError = useCallback(
    (error: unknown, fallbackMessage: string, fallbackCode: LaqtaErrorCode = 'UNKNOWN') => {
      const payload = toErrorPayload(error, 'ui', {
        code: fallbackCode,
        userMessage: fallbackMessage,
        severity: 'error',
      });
      console.error(`[${payload.code}]`, payload.technicalMessage || payload.userMessage);
      showToast(payload.userMessage, mapSeverityToVariant(payload.severity));
    },
    [showToast]
  );

  const context: CaptureContext = {
    settings,
    getQualityPreset,
    ui,
    setIsCapturing,
    showToast,
    reportError,
  };
  const { handleCapture, handleViewportCapture } = createBreakpointCaptureActions(context);
  const {
    handleElementCapture,
    handleRegionCapture,
    handleSectionCapture,
    handleMobileSimulatorCapture,
  } = createSelectionCaptureActions(context);
  const { handleFullPageCapture, handleFullPageAllCapture, handleWhateverCapture } =
    createFullPageCaptureActions(context);
  const { handleScrollUp, handleScrollToTop, handleScrollToBottom } = createScrollActions(context);

  const cancelOperation = useCallback(async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
          {
            type: BackgroundMessageType.CancelCapture,
            tabId: tab.id,
          },
          { timeoutMs: QUICK_TIMEOUT_MS, source: 'ui' }
        );

        // Only set isCapturing to false once we get confirmation
        if (response?.ok) {
          // Give it a bit of time for cleanup in background
          await new Promise((resolve) => setTimeout(resolve, 500));
          setIsCapturing(false);
        }
      }
    } catch (error) {
      console.error('Error cancelling operation:', error);
      reportError(error, 'Failed to cancel capture.', 'MESSAGE_TIMEOUT');
      // Even if there's an error, we should stop capturing
      setIsCapturing(false);
    }
  }, [setIsCapturing, reportError]);

  const handleOpenEditor = async () => {
    try {
      if (chrome.runtime?.openOptionsPage) {
        await chrome.runtime.openOptionsPage();
        return;
      }

      await chrome.tabs.create({
        url: chrome.runtime.getURL('editor.html'),
        active: true,
      });
    } catch (error) {
      console.error('Error opening the editor:', error);
      reportError(error, 'Could not open editor.', 'UNKNOWN');
    }
  };

  return {
    handleCapture,
    handleViewportCapture,
    handleElementCapture,
    handleRegionCapture,
    handleFullPageCapture,
    handleMobileSimulatorCapture,
    handleScrollUp,
    handleScrollToTop,
    handleScrollToBottom,
    handleWhateverCapture,
    handleFullPageAllCapture,
    handleSectionCapture,
    handleOpenEditor,
    cancelOperation,
  };
};
