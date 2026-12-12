// Handlers for the capture-flow messages (breakpoints, full page, section breakpoints, viewport).

import { BackgroundMessageType } from '@/shared/messageTypes';
import { captureAll } from '../flows/breakpoints';
import { captureCurrentViewport } from '../flows/viewport';
import { captureFullPageAll } from '../flows/fullPageBreakpoints';
import { captureSectionBreakpoints } from '../flows/section';
import { captureWhateverSequence } from '../flows/fullPage';
import { captureFullPageNativeAndDownload } from '../nativeFullPageCapture';
import { withCancellation } from '../operations';
import { showToastOnPage } from '../notifications';
import { toErrorPayload } from '@/errors/laqtaErrors';
import type { CaptureOptions } from '@/types/messages';
import type { FullPageCaptureWarning } from '@/types/capture';
import { incrementScreenshotCount } from '../storage';
import type { MessageHandlerMap } from './types';

/**
 * When the popup closed to let a clipboard copy run, nobody is listening for the
 * response, so surface the failure as a toast on the page instead.
 */
const toastFailureIfRequested = async (
  tabId: number,
  options: CaptureOptions | undefined,
  error: unknown,
  userMessage: string
): Promise<void> => {
  if (!options?.notifyOnError) return;
  const payload = toErrorPayload(error, 'background', {
    code: 'CAPTURE_FAILED',
    userMessage,
    severity: 'error',
  });
  await showToastOnPage(tabId, {
    message: payload.userMessage,
    variant: payload.severity === 'warning' ? 'warning' : 'error',
    duration: 4500,
  });
};

/**
 * A full-page result that holds no image: a size warning, or a preflight that only ran the
 * size check. Only a real capture counts towards the screenshot total.
 */
const isFullPageResultWithoutImage = (result: unknown): boolean =>
  !!result && typeof result === 'object' && ('warning' in result || 'preflight' in result);

/**
 * A size warning sent back to a popup that has already closed (the copy path) would be
 * lost, so show it on the page instead.
 */
const toastWarningIfRequested = async (
  tabId: number,
  options: CaptureOptions | undefined,
  result: unknown
): Promise<void> => {
  if (!options?.notifyOnError) return;
  if (!(result && typeof result === 'object' && 'warning' in result)) return;
  const { warning } = result as { warning: FullPageCaptureWarning };
  await showToastOnPage(tabId, {
    message: `This page is too large to capture in one image (${warning.estimatedWidth.toLocaleString()} x ${warning.estimatedHeight.toLocaleString()} px). Open LaQta and try again to proceed anyway.`,
    variant: 'warning',
    duration: 6000,
  });
};

export const captureHandlers: MessageHandlerMap = {
  [BackgroundMessageType.CaptureBreakpoints]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureBreakpoints,
          async () => {
            await captureAll(message.tabId, message.options || {});
          }
        );
        respondOk();
      } catch (e) {
        respondError(e, { code: 'CAPTURE_FAILED', userMessage: 'Breakpoint capture failed.' });
      }
    },
  },
  [BackgroundMessageType.CaptureFullPageSequential]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        const result = await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureFullPageSequential,
          async () => {
            return await captureWhateverSequence(message.tabId, message.options || {});
          }
        );
        if (!isFullPageResultWithoutImage(result)) {
          await incrementScreenshotCount();
        }
        await toastWarningIfRequested(message.tabId, message.options, result);
        respondOk({ result });
      } catch (e) {
        await toastFailureIfRequested(
          message.tabId,
          message.options,
          e,
          'Full-page capture failed.'
        );
        respondError(e, { code: 'CAPTURE_FAILED', userMessage: 'Full-page capture failed.' });
      }
    },
  },
  [BackgroundMessageType.CaptureFullPageNative]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        const result = await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureFullPageNative,
          async () => captureFullPageNativeAndDownload(message.tabId, message.options || {})
        );
        if (!isFullPageResultWithoutImage(result)) {
          await incrementScreenshotCount();
        }
        await toastWarningIfRequested(message.tabId, message.options, result);
        respondOk({ result });
      } catch (e) {
        await toastFailureIfRequested(
          message.tabId,
          message.options,
          e,
          'Full-page capture failed.'
        );
        respondError(e, { code: 'CAPTURE_FAILED', userMessage: 'Full-page capture failed.' });
      }
    },
  },
  [BackgroundMessageType.CaptureFullPageBreakpoints]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        const result = await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureFullPageBreakpoints,
          async () => {
            return await captureFullPageAll(message.tabId, message.options || {});
          }
        );
        respondOk(result ? { result } : {});
      } catch (e) {
        respondError(e, { code: 'CAPTURE_FAILED', userMessage: 'Full-page capture failed.' });
      }
    },
  },
  [BackgroundMessageType.CaptureFullPageBreakpointsStandard]: {
    requiresTab: true,
    handle: async ({ respondError }) => {
      try {
        throw new Error(
          'Standard breakpoint full-page capture cannot emulate breakpoint widths without the debugger API. Enable high-quality full-page capture for breakpoint full-page screenshots.'
        );
      } catch (e) {
        respondError(e, {
          code: 'CAPTURE_FAILED',
          userMessage: 'Standard breakpoint full-page capture requires high-quality mode.',
          severity: 'warning',
        });
      }
    },
  },
  // Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
  // feature. See docs/architecture/messages.md#dormant-features.
  [BackgroundMessageType.CaptureSectionBreakpoints]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureSectionBreakpoints,
          async () => captureSectionBreakpoints(message.tabId, message.options || {})
        );
        respondOk();
      } catch (e) {
        respondError(e, { code: 'CAPTURE_FAILED', userMessage: 'Section capture failed.' });
      }
    },
  },
  [BackgroundMessageType.CaptureViewport]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        const result = await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureViewport,
          async () => captureCurrentViewport(message.tabId, message.options || {})
        );
        await incrementScreenshotCount();
        respondOk({ result });
      } catch (e) {
        await toastFailureIfRequested(
          message.tabId,
          message.options,
          e,
          'Viewport capture failed.'
        );
        respondError(e, { code: 'CAPTURE_FAILED', userMessage: 'Viewport capture failed.' });
      }
    },
  },
};
