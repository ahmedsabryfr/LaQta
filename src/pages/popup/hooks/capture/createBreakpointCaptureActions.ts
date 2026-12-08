// Popup actions that capture the viewport or every configured breakpoint.
import { BackgroundMessageType } from '@/shared/messageTypes';
import { sendRuntimeMessageWithTimeout } from '@/shared/messaging';
import type { OutputAction } from '@/types/common';
import type { MessageResponse } from '@/types/messages';
import type { CaptureContext } from './captureContext';
import { CAPTURE_TIMEOUT_MS, QUICK_TIMEOUT_MS, dispatchAndClosePopup } from './captureContext';

export const createBreakpointCaptureActions = ({
  settings,
  getQualityPreset,
  setIsCapturing,
  showToast,
  reportError,
}: CaptureContext) => {
  const handleCapture = async () => {
    setIsCapturing(true);
    try {
      if (settings.breakpoints.length === 0) {
        showToast('Select at least one breakpoint first', 'warning');
        setIsCapturing(false);
        return null;
      }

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

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.CaptureBreakpoints,
          tabId: tab.id,
          options,
        },
        { timeoutMs: CAPTURE_TIMEOUT_MS, source: 'ui' }
      );
      if (!response?.ok) {
        reportError(response?.error, 'Breakpoint capture failed.', 'CAPTURE_FAILED');
        setIsCapturing(false);
        return;
      }
      // Success - all breakpoints captured
      setIsCapturing(false);
    } catch (error) {
      console.error('Breakpoint capture failed:', error);
      reportError(error, 'Breakpoint capture failed.', 'CAPTURE_FAILED');
      setIsCapturing(false);
    }
  };

  const handleViewportCapture = async (outputAction: OutputAction = 'download') => {
    const format = settings.imageFormat;
    const { qualityPreset, imageQuality } = getQualityPreset();
    const options = {
      delayMs: settings.delayMs,
      qualityPreset,
      imageFormat: format,
      imageQuality,
      prefix: settings.prefix,
      outputAction,
    };

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (outputAction === 'copy') {
      await dispatchAndClosePopup({
        type: BackgroundMessageType.CaptureViewport,
        tabId: tab.id,
        options: { ...options, notifyOnError: true },
      });
      return;
    }

    try {
      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.CaptureViewport,
          tabId: tab.id,
          options,
        },
        { timeoutMs: QUICK_TIMEOUT_MS, source: 'ui' }
      );

      if (!response?.ok) {
        reportError(response?.error, 'Viewport capture failed.', 'CAPTURE_FAILED');
      }
    } catch (error) {
      console.error('Error:', error);
      reportError(error, 'Viewport capture failed.', 'CAPTURE_FAILED');
    }
  };

  return {
    handleCapture,
    handleViewportCapture,
  };
};
