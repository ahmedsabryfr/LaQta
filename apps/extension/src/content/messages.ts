// Message handlers for content script

import { BackgroundMessageType } from '@/shared/messageTypes';
import { toErrorPayload } from '@/errors/laqtaErrors';
import type { ErrorSeverity, LaqtaErrorCode } from '@/types/errors';
import { safeSendResponse } from '@/shared/messaging';

declare global {
  interface Window {
    __laqtaContent?: Record<string, unknown>;
  }
}

import { detectFixedHeader } from './utils';

import { convertStickyElements, restoreConvertedElements } from './sticky';
import { restoreTrackedIfAny } from './convertedElements';
import { contentMessageHandlers } from './message-handlers';
import {
  getPageMetrics,
  scrollToTop,
  scrollDown,
  scrollUp,
  scrollToBottom,
  scrollDownWithSticky,
  scrollUpWithSticky,
} from './scroll';
import { getVisibleElements, scrollToFirstVisible } from './visibleElements';
import { clearMarkedSection, findMarkedSection, scrollToMarkedSection } from './section';
import { showToast } from './notifications';
import {
  selectSectionElement,
  selectElementRect,
  selectAreaRect,
  editSelectedRegion,
} from './selection/index';

/**
 * Get the current header info
 */
export const getHeaderInfo = () => {
  const headerInfo = detectFixedHeader();
  return headerInfo;
};

/**
 * Register all message handlers
 */
export const registerMessageHandlers = () => {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    const respondOk = (payload: Record<string, unknown> = {}) => {
      safeSendResponse(sendResponse, { ok: true, ...payload });
    };

    const respondError = (
      error: unknown,
      fallback?: { code: LaqtaErrorCode; userMessage: string; severity?: ErrorSeverity }
    ) => {
      safeSendResponse(sendResponse, {
        ok: false,
        error: toErrorPayload(error, 'content', {
          code: fallback?.code || 'UNKNOWN',
          userMessage: fallback?.userMessage || 'An unexpected error occurred.',
          severity: fallback?.severity || 'error',
        }),
      });
    };

    const handle = async () => {
      if (!msg || typeof msg !== 'object') {
        respondError(new Error('Invalid message'), {
          code: 'INVALID_MESSAGE',
          userMessage: 'Invalid message received.',
          severity: 'warning',
        });
        return;
      }

      const handler = contentMessageHandlers.get(msg.type);
      if (!handler) {
        console.warn('Unknown message type:', msg.type);
        respondError(new Error('Unknown message type'), {
          code: 'INVALID_MESSAGE',
          userMessage: 'Unknown message type.',
          severity: 'warning',
        });
        return;
      }
      await handler({ message: msg, respondOk, respondError });
    };

    handle().catch((error) => {
      console.error('Error processing message:', error);
      respondError(error);
    });

    return true;
  });
};

/**
 * Setup global event listeners for cleanup
 */
export const setupCleanupListeners = () => {
  // Auto-restore on page unload
  window.addEventListener('beforeunload', () => {
    restoreTrackedIfAny();
  });

  // Restore on extension context disconnect
  chrome.runtime.onConnect.addListener((port) => {
    port.onDisconnect.addListener(() => {
      restoreTrackedIfAny();
    });
  });

  // Global Esc key listener for cancellation
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted) return;

      if (e.key === 'Escape') {
        chrome.runtime
          .sendMessage({
            type: BackgroundMessageType.CancelCapture,
          })
          .catch((err) => {
            console.warn('Could not send cancellation message:', err);
          });
      }
    },
    true
  );
};

/**
 * Expose utilities on window.__laqtaContent for direct script access
 */
export const exposeUtilities = () => {
  window.__laqtaContent = window.__laqtaContent || {};
  window.__laqtaContent.lastHeader = { height: 0 };

  // Utils
  window.__laqtaContent.getHeaderInfo = getHeaderInfo;

  // Scroll
  window.__laqtaContent.scrollToTop = scrollToTop;
  window.__laqtaContent.getPageMetrics = getPageMetrics;
  window.__laqtaContent.getVisibleElements = getVisibleElements;
  window.__laqtaContent.scrollToFirstVisible = scrollToFirstVisible;
  window.__laqtaContent.scrollDown = scrollDown;
  window.__laqtaContent.scrollUp = scrollUp;
  window.__laqtaContent.scrollToBottom = scrollToBottom;
  window.__laqtaContent.scrollDownWithSticky = scrollDownWithSticky;
  window.__laqtaContent.scrollUpWithSticky = scrollUpWithSticky;

  // Sticky
  window.__laqtaContent.convertStickyElements = convertStickyElements;
  window.__laqtaContent.restoreConvertedElements = restoreConvertedElements;

  // Section
  window.__laqtaContent.clearMarkedSection = clearMarkedSection;
  window.__laqtaContent.findMarkedSection = findMarkedSection;
  window.__laqtaContent.scrollToMarkedSection = scrollToMarkedSection;

  // Notifications
  window.__laqtaContent.showToast = showToast;

  // Selection UI
  window.__laqtaContent.selectSectionElement = selectSectionElement;
  window.__laqtaContent.selectElementRect = selectElementRect;
  window.__laqtaContent.selectAreaRect = selectAreaRect;
  window.__laqtaContent.editSelectedRegion = editSelectedRegion;
};
