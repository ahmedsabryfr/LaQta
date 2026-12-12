// Popup actions that capture the full page, alone or across breakpoints.
import {
  BackgroundMessageType,
  ContentMessageType,
  type BackgroundMessageTypeValue,
} from '@/shared/messageTypes';
import { sendRuntimeMessageWithTimeout, sendTabMessageWithTimeout } from '@/shared/messaging';
import type { OutputAction } from '@/types/common';
import type { FullPageCaptureWarning, FullPageWarningSource } from '@/types/capture';
import type { CaptureOptions, MessageResponse } from '@/types/messages';
import type { CaptureContext } from './captureContext';
import { FULL_PAGE_TIMEOUT_MS, QUICK_TIMEOUT_MS, dispatchAndClosePopup } from './captureContext';

/** Reads a size warning out of a full-page response, tagged with the path that produced it. */
const readWarning = (
  response: MessageResponse | undefined,
  source: FullPageWarningSource
): FullPageCaptureWarning | null => {
  const result = response?.ok ? response.result : undefined;
  if (result && typeof result === 'object' && 'warning' in result) {
    return { ...(result.warning as FullPageCaptureWarning), source };
  }
  return null;
};

export const createFullPageCaptureActions = ({
  settings,
  getQualityPreset,
  setIsCapturing,
  showToast,
  reportError,
}: CaptureContext) => {
  /**
   * Sends one full-page request and waits for it. Returns the size warning when the page is
   * too large and `forceProceed` was not set; reports failures itself.
   */
  const requestFullPage = async (
    type: BackgroundMessageTypeValue,
    tabId: number,
    options: CaptureOptions,
    source: FullPageWarningSource
  ): Promise<{ ok: boolean; warning: FullPageCaptureWarning | null }> => {
    const response = await sendRuntimeMessageWithTimeout<MessageResponse>(
      { type, tabId, options },
      { timeoutMs: FULL_PAGE_TIMEOUT_MS, source: 'ui' }
    );
    if (!response?.ok) {
      reportError(response?.error, 'Full page capture failed.', 'CAPTURE_FAILED');
      return { ok: false, warning: null };
    }
    return { ok: true, warning: readWarning(response, source) };
  };

  /**
   * Copy closes the popup before the capture runs (the clipboard needs the page focused),
   * so a size warning sent back then would be lost. Run the size check first while the popup
   * is still open; once it is clear, or the user chose to proceed, dispatch with
   * `forceProceed` so the background does not stop at the same check again.
   */
  const copyFullPage = async (
    type: BackgroundMessageTypeValue,
    tabId: number,
    options: CaptureOptions,
    source: FullPageWarningSource
  ): Promise<FullPageCaptureWarning | null> => {
    if (!options.forceProceed) {
      const preflight = await requestFullPage(
        type,
        tabId,
        { ...options, preflightOnly: true },
        source
      );
      if (!preflight.ok || preflight.warning) {
        setIsCapturing(false);
        return preflight.warning;
      }
    }

    await dispatchAndClosePopup({
      type,
      tabId,
      options: { ...options, forceProceed: true, notifyOnError: true },
    });
    return null;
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
      if (tab?.id == null) {
        setIsCapturing(false);
        return null;
      }

      const { qualityPreset, imageQuality } = getQualityPreset();
      const useHighQuality = settings.highQualityFullPage && !preferStandard;
      const options: CaptureOptions = {
        breakpoints: settings.breakpoints,
        delayMs: Math.max(500, settings.delayMs),
        qualityPreset,
        imageFormat: settings.imageFormat,
        imageQuality,
        prefix: settings.prefix,
        outputAction: 'download',
        forceProceed,
      };

      const messageType = useHighQuality
        ? BackgroundMessageType.CaptureFullPageBreakpoints
        : BackgroundMessageType.CaptureFullPageBreakpointsStandard;

      const { warning } = await requestFullPage(
        messageType,
        tab.id,
        options,
        useHighQuality ? 'high-quality' : 'standard'
      );
      setIsCapturing(false);
      return warning;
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

      const { qualityPreset, imageQuality } = getQualityPreset();
      const useHighQuality = settings.highQualityFullPage && !preferStandard;

      if (useHighQuality) {
        // High quality mode: sequential, debugger-driven capture. Check the content script first.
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
      }

      const messageType = useHighQuality
        ? BackgroundMessageType.CaptureFullPageSequential
        : BackgroundMessageType.CaptureFullPageNative;
      const source: FullPageWarningSource = useHighQuality ? 'high-quality' : 'standard';
      const options: CaptureOptions = useHighQuality
        ? {
            imageFormat: settings.imageFormat,
            qualityPreset,
            imageQuality,
            prefix: settings.prefix,
            delayMs: settings.delayMs,
            outputAction,
            forceProceed,
          }
        : // Standard mode: normal visible-tab screenshots, scrolling and stitching.
          {
            delayMs: Math.max(500, settings.delayMs),
            qualityPreset,
            imageFormat: settings.imageFormat,
            imageQuality,
            prefix: settings.prefix,
            outputAction,
            forceProceed,
          };

      if (outputAction === 'copy') {
        return await copyFullPage(messageType, tab.id, options, source);
      }

      const { warning } = await requestFullPage(messageType, tab.id, options, source);
      setIsCapturing(false);
      return warning;
    } catch (error) {
      console.error('Error in full page capture:', error);
      reportError(error, 'Full page capture failed.', 'CAPTURE_FAILED');
      setIsCapturing(false);
      return null;
    }
  };

  /** Full page on the standard (native) path, whatever the high-quality setting. */
  const handleFullPageCapture = (
    outputAction: OutputAction = 'download',
    forceProceed = false
  ): Promise<FullPageCaptureWarning | null> =>
    handleWhateverCapture(outputAction, forceProceed, true);

  return {
    handleFullPageCapture,
    handleFullPageAllCapture,
    handleWhateverCapture,
  };
};
