// Shared types for content script message handlers.

import type { ContentMessageTypeValue } from '@/shared/messageTypes';
import type { ContentMessage } from '@/types/messages';
import type { ErrorSeverity, LaqtaErrorCode } from '@/types/errors';

export interface ContentMessageContext<TMessage extends ContentMessage = ContentMessage> {
  message: TMessage;
  respondOk: (payload?: Record<string, unknown>) => void;
  respondError: (
    error: unknown,
    fallback?: { code: LaqtaErrorCode; userMessage: string; severity?: ErrorSeverity }
  ) => void;
}

/**
 * A handler must call respondOk or respondError exactly once (possibly after awaiting).
 * The listener keeps the response channel open (returns true) for every message.
 */
export type ContentMessageHandler<K extends ContentMessageTypeValue = ContentMessageTypeValue> = (
  context: ContentMessageContext<Extract<ContentMessage, { type: K }>>
) => void | Promise<void>;

/** Handlers for a subset K of message types. */
export type ContentMessageHandlers<K extends ContentMessageTypeValue> = {
  [P in K]: ContentMessageHandler<P>;
};

/** Every content message type must have a handler. */
export type ContentMessageHandlerMap = ContentMessageHandlers<ContentMessageTypeValue>;
