// Handlers for converting and restoring sticky/fixed elements.

import { ContentMessageType } from '@/shared/messageTypes';
import type { ConvertedElement } from '@/types/background';
import { convertAndTrackStickyElements, restoreTrackedAndExplicit } from '../convertedElements';
import type { ContentMessageHandlers } from './types';

export const stickyHandlers: ContentMessageHandlers<
  typeof ContentMessageType.ConvertStickyElements | typeof ContentMessageType.RestoreStickyElements
> = {
  [ContentMessageType.ConvertStickyElements]: ({ respondOk }) => {
    const convertedElements = convertAndTrackStickyElements();
    respondOk({ result: convertedElements, convertedCount: convertedElements.length });
  },
  [ContentMessageType.RestoreStickyElements]: ({ message, respondOk }) => {
    restoreTrackedAndExplicit(message.convertedElements as ConvertedElement[] | undefined);
    respondOk();
  },
};
