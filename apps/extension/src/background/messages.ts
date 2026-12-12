import { BackgroundMessageType } from '@/shared/messageTypes';
import { messageHandlers } from './message-handlers';
import { toErrorPayload } from '@/errors/laqtaErrors';
import { safeSendResponse } from '@/shared/messaging';
import type { MessageResponse } from '@/types/messages';
import type { ErrorSeverity, LaqtaErrorCode } from '@/types/errors';
import { isExtensionPageSender } from './senderGuard';
import { isSettingsMessage } from '@/shared/settings/messages';

// Message types that start captures or selection flows. Only extension pages
// (popup, editor, etc.) may send these; content scripts run alongside page
// scripts and must not be able to trigger privileged capture work.
const PRIVILEGED_MESSAGE_TYPES = new Set([
  BackgroundMessageType.CaptureBreakpoints,
  BackgroundMessageType.CaptureFullPageSequential,
  BackgroundMessageType.CaptureFullPageNative,
  BackgroundMessageType.CaptureFullPageBreakpoints,
  BackgroundMessageType.CaptureFullPageBreakpointsStandard,
  BackgroundMessageType.SelectAndCaptureSection,
  BackgroundMessageType.SelectSection,
  BackgroundMessageType.CaptureSectionBreakpoints,
  BackgroundMessageType.CaptureViewport,
  BackgroundMessageType.CaptureElement,
  BackgroundMessageType.CaptureRegion,
]);

export const registerMessageHandlers = () => {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (isSettingsMessage(message)) {
      return false;
    }
    // Dormant: nothing sends or reads capture progress; kept on purpose for a possible future
    // progress UI. See docs/architecture/messages.md#dormant-features.
    if (message?.type === BackgroundMessageType.CaptureProgress) {
      return false;
    }

    let hasResponded = false;

    const respondOk = (payload: Record<string, unknown> = {}) => {
      if (hasResponded) return;
      hasResponded = true;
      safeSendResponse(sendResponse, { ok: true, ...payload } as MessageResponse);
    };

    const respondError = (
      error: unknown,
      fallback?: { code: LaqtaErrorCode; userMessage: string; severity?: ErrorSeverity }
    ) => {
      if (hasResponded) return;
      hasResponded = true;
      safeSendResponse(sendResponse, {
        ok: false,
        error: toErrorPayload(error, 'background', {
          code: fallback?.code || 'UNKNOWN',
          userMessage: fallback?.userMessage || 'Something went wrong.',
          severity: fallback?.severity || 'error',
        }),
      } as MessageResponse);
    };

    (async () => {
      const fromExtensionPage = isExtensionPageSender(sender);
      if (PRIVILEGED_MESSAGE_TYPES.has(message?.type) && !fromExtensionPage) {
        console.warn(
          'Rejected privileged message from untrusted sender:',
          message?.type,
          sender.url
        );
        respondError(new Error('Untrusted message sender'), {
          code: 'INVALID_MESSAGE',
          userMessage: 'This request is not allowed from here.',
          severity: 'warning',
        });
        return;
      }

      const handler = messageHandlers.get(message?.type);
      if (handler && (!handler.requiresTab || message.tabId)) {
        await handler.handle({
          message,
          sender,
          fromExtensionPage,
          sendResponse,
          respondOk,
          respondError,
        });
      } else {
        respondError(new Error('Unknown message type'), {
          code: 'INVALID_MESSAGE',
          userMessage: 'Unknown request.',
          severity: 'warning',
        });
      }
    })().catch((error) => {
      respondError(error, {
        code: 'UNKNOWN',
        userMessage: 'Unexpected error in background handler.',
        severity: 'error',
      });
    });
    return true;
  });
};
