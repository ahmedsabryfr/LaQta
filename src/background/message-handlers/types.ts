// Shared types for background message handlers.

import type { ErrorSeverity, LaqtaErrorCode } from '@/types/errors';
import type { CaptureOptions } from '@/types/messages';

/**
 * Shape handlers read from an incoming message. The listener only checks `type` (and `tabId` for
 * handlers with `requiresTab`), so `tabId` is guaranteed only for those handlers.
 */
export interface HandlerMessage {
  type: string;
  tabId: number;
  options?: CaptureOptions;
}

export interface MessageHandlerContext {
  message: HandlerMessage;
  sender: chrome.runtime.MessageSender;
  /** True when the sender is an extension page (popup, editor, ...), not a content script. */
  fromExtensionPage: boolean;
  sendResponse: (response?: unknown) => void;
  respondOk: (payload?: Record<string, unknown>) => void;
  respondError: (
    error: unknown,
    fallback?: { code: LaqtaErrorCode; userMessage: string; severity?: ErrorSeverity }
  ) => void;
}

export interface MessageHandlerEntry {
  /** When true the handler only runs if the message carries a tabId. */
  requiresTab: boolean;
  handle: (context: MessageHandlerContext) => Promise<void>;
}

export type MessageHandlerMap = Record<string, MessageHandlerEntry>;
