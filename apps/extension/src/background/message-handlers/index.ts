// Registry of all background message handlers, keyed by message type.

import { captureHandlers } from './capture';
import { selectionHandlers } from './selection';
import { stateHandlers } from './state';
import type { MessageHandlerEntry } from './types';

export const messageHandlers: ReadonlyMap<string, MessageHandlerEntry> = new Map(
  Object.entries({ ...captureHandlers, ...selectionHandlers, ...stateHandlers })
);
