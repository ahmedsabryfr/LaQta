// Popup actions that capture the full page, alone or across breakpoints.
import { BackgroundMessageType, ContentMessageType } from '@/shared/messageTypes';
import { sendRuntimeMessageWithTimeout, sendTabMessageWithTimeout } from '@/shared/messaging';
import type { OutputAction } from '@/types/common';
import type { FullPageCaptureWarning } from '@/types/capture';
import type { MessageResponse } from '@/types/messages';
import type { CaptureContext } from './captureContext';
import { FULL_PAGE_TIMEOUT_MS, QUICK_TIMEOUT_MS, dispatchAndClosePopup } from './captureContext';

export const createFullPageCaptureActions = ({
  settings,
  getQualityPreset,
  setIsCapturing,
  showToast,
  reportError,
}: CaptureContext) => {
  const handleFullPageCapture = async (
    outputAction: OutputAction = 'download'
  ): Promise<FullPageCaptureWarning | null> => {
    setIsCapturing(true);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        setIsCapturing(false);
        return null;
      }

      const format = settings.imageFormat;
      const { qualityPreset, imageQuality } = getQualityPreset();
      const options = {
        fullPage: true,
        delayMs: Math.max(500, settings.delayMs),
        qualityPreset,
        imageFormat: format,
        imageQuality,
        prefix: settings.prefix,
        outputAction,
      };

      if (outputAction === 'copy') {
        await dispatchAndClosePopup({
          type: BackgroundMessageType.CaptureFullPageNative,
          tabId: tab.id,
          options: { ...options, notifyOnError: true },
        });
        return null;
      }

      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: BackgroundMessageType.CaptureFullPageNative,
          tabId: tab.id,
          options,
        },
        { timeoutMs: FULL_PAGE_TIMEOUT_MS, source: 'ui' }
      );

      if (response && response.ok) {
        if (
          response.result &&
          typeof response.result === 'object' &&
          'warning' in response.result
        ) {
          setIsCapturing(false);
          return response.result.warning as FullPageCaptureWarning;
        }
        // Success - full page capture completed
        setIsCapturing(false);
        return null;
      } else {
        reportError(response?.error, 'Full page capture failed.', 'CAPTURE_FAILED');
        setIsCapturing(false);
        return null;
      }
    } catch (error) {
      console.error('Error:', error);
      reportError(error, 'Full page capture failed.', 'CAPTURE_FAILED');
      setIsCapturing(false);
      return null;
    }
  };

  const handleFullPageAllCapture = async (
    forceProceed = false,
    preferStandard = false
  ): Promise<FullPageCaptureWarning | null> => {
    setIsCapturing(true);
    try {
      if (settings.breakpoints.length === 0) {
        showToast('Select at least one breakpoint first', 'warning');
        setIsCapturing(false);
        return null;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        setIsCapturing(false);
        return null;
      }

      const format = settings.imageFormat;
      const { qualityPreset, imageQuality } = getQualityPreset();
      const useHighQuality = settings.highQualityFullPage && !preferStandard;
      const options = {
        breakpoints: settings.breakpoints,
        fullPage: true,
        delayMs: Math.max(500, settings.delayMs),
        qualityPreset,
        imageFormat: format,
        imageQuality,
        prefix: settings.prefix,
        highQualityFullPage: useHighQuality,
        outputAction: 'download' as OutputAction,
        forceProceed,
      };

      const messageType = useHighQuality
        ? BackgroundMessageType.CaptureFullPageBreakpoints
        : BackgroundMessageType.CaptureFullPageBreakpointsStandard;

      const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
        {
          type: messageType,
          tabId: tab.id,
          options,
        },
        { timeoutMs: FULL_PAGE_TIMEOUT_MS, source: 'ui' }
      );

      if (response && response.ok) {
        if (
          response.result &&
          typeof response.result === 'object' &&
          'warning' in response.result
        ) {
          setIsCapturing(false);
          return response.result.warning as FullPageCaptureWarning;
        }
        setIsCapturing(false);
        return null;
      } else {
        reportError(response?.error, 'Full page capture failed.', 'CAPTURE_FAILED');
        setIsCapturing(false);
        return null;
      }
    } catch (error) {
      console.error('Error:', error);
      reportError(error, 'Full page capture failed.', 'CAPTURE_FAILED');
      setIsCapturing(false);
      return null;
    }
  };

  const handleWhateverCapture = async (
    outputAction: OutputAction = 'download',
    forceProceed = false,
    preferStandard = false
  ): Promise<FullPageCaptureWarning | null> => {
    setIsCapturing(true);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id == null) {
        console.error('No active tab found');
        setIsCapturing(false);
        return null;
      }

      const format = settings.imageFormat;
      const { qualityPreset, imageQuality } = getQualityPreset();
      const useHighQuality = settings.highQualityFullPage && !preferStandard;
      const options = {
        imageFormat: format,
        qualityPreset,
        imageQuality,
        prefix: settings.prefix,
        delayMs: settings.delayMs,
        outputAction,
        forceProceed,
      };

      if (useHighQuality) {
        // High quality mode: use sequential scroll-based capture
        // First verify content script is available
        try {
          await sendTabMessageWithTimeout<MessageResponse>(
            tab.id,
            { type: ContentMessageType.GetScrollPosition },
            { timeoutMs: QUICK_TIMEOUT_MS, source: 'ui' }
          );
        } catch (testError) {
          console.error('Content script not responding:', testError);
          reportError(
            testError,
            'Content script not loaded. Please refresh and try again.',
            'CONTENT_SCRIPT_UNAVAILABLE'
          );
          setIsCapturing(false);
          return null;
        }

        if (outputAction === 'copy') {
          await dispatchAndClosePopup({
            type: BackgroundMessageType.CaptureFullPageSequential,
            tabId: tab.id,
            options: { ...options, notifyOnError: true },
          });
          return null;
        }

        // Start the sequential capture process
        const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
          {
            type: BackgroundMessageType.CaptureFullPageSequential,
            tabId: tab.id,
            options,
          },
          { timeoutMs: FULL_PAGE_TIMEOUT_MS, source: 'ui' }
        );

        if (response && response.ok) {
          if (
            response.result &&
            typeof response.result === 'object' &&
            'warning' in response.result
          ) {
            setIsCapturing(false);
            return response.result.warning as FullPageCaptureWarning;
          }
          setIsCapturing(false);
          return null;
        } else {
          reportError(response?.error, 'Full page capture failed.', 'CAPTURE_FAILED');
          setIsCapturing(false);
          return null;
        }
      } else {
        // Standard mode: use normal visible-tab screenshots, scrolling and stitching.
        const standardOptions = {
          fullPage: true,
          delayMs: Math.max(500, settings.delayMs),
          qualityPreset,
          imageFormat: format,
          imageQuality,
          prefix: settings.prefix,
          outputAction,
        };

        if (outputAction === 'copy') {
          await dispatchAndClosePopup({
            type: BackgroundMessageType.CaptureFullPageNative,
            tabId: tab.id,
            options: { ...standardOptions, notifyOnError: true },
          });
          return null;
        }

        const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
          {
            type: BackgroundMessageType.CaptureFullPageNative,
            tabId: tab.id,
            options: standardOptions,
          },
          { timeoutMs: FULL_PAGE_TIMEOUT_MS, source: 'ui' }
        );

        if (response && response.ok) {
          if (
            response.result &&
            typeof response.result === 'object' &&
            'warning' in response.result
          ) {
            setIsCapturing(false);
            return response.result.warning as FullPageCaptureWarning;
          }
          setIsCapturing(false);
          return null;
        } else {
          reportError(response?.error, 'Full page capture failed.', 'CAPTURE_FAILED');
          setIsCapturing(false);
          return null;
        }
      }
    } catch (error) {
      console.error('Error in full page capture:', error);
      reportError(error, 'Full page capture failed.', 'CAPTURE_FAILED');
      setIsCapturing(false);
      return null;
    }
  };

  return {
    handleFullPageCapture,
    handleFullPageAllCapture,
    handleWhateverCapture,
  };
};
