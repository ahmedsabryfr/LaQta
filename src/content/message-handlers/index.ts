// Registry of all content script message handlers, keyed by message type.

import { feedbackHandlers } from './feedback';
import { pageHandlers } from './page';
import { selectionHandlers } from './selection';
import { stickyHandlers } from './sticky';
import type { ContentMessageHandler, ContentMessageHandlerMap } from './types';

// Typed as the full map so a ContentMessageType without a handler fails to compile.
const handlerMap: ContentMessageHandlerMap = {
  ...feedbackHandlers,
  ...pageHandlers,
  ...selectionHandlers,
  ...stickyHandlers,
};

export const contentMessageHandlers: ReadonlyMap<string, ContentMessageHandler> = new Map(
  Object.entries(handlerMap) as [string, ContentMessageHandler][]
);
