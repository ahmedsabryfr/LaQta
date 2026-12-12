// Handlers for capture-state messages (cancel, is-capturing query).

import { BackgroundMessageType } from '@/shared/messageTypes';
import { activeOperations } from '../operations';
import { clearCaptureProgressSession } from '../captureProgress';
import { safeSendResponse } from '@/shared/messaging';
import type { MessageHandlerMap } from './types';

export const stateHandlers: MessageHandlerMap = {
  [BackgroundMessageType.CancelCapture]: {
    requiresTab: false,
    handle: async ({ message, sender, respondOk, fromExtensionPage }) => {
      // Content scripts (page context) may only cancel their own tab; extension pages
      // name the tab explicitly.
      const tabId = fromExtensionPage ? message.tabId || sender.tab?.id : sender.tab?.id;
      if (tabId && activeOperations.has(tabId)) {
        const op = activeOperations.get(tabId);
        if (op) op.cancelled = true;
        await clearCaptureProgressSession();
        respondOk({ cancelled: true });
      } else {
        respondOk({ cancelled: false, reason: 'no_active_operation' });
      }
    },
  },
  [BackgroundMessageType.GetCapturingState]: {
    requiresTab: false,
    handle: async ({ sendResponse }) => {
      // Check if any tab has an active operation
      const isCapturing = activeOperations.size > 0;
      safeSendResponse(sendResponse, { isCapturing });
    },
  },
};
