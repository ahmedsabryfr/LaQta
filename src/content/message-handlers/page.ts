// Handlers for scrolling, page metrics, header detection and visible-element tracking.

import { ContentMessageType } from '@/shared/messageTypes';
import { convertAndTrackStickyElements } from '../convertedElements';
import { getPageMetrics, scrollToTop, scrollDown, scrollUp, scrollToBottom } from '../scroll';
import { getVisibleElements, scrollToFirstVisible } from '../visibleElements';
import { detectFixedHeader } from '../utils';
import type { ContentMessageHandlers } from './types';

type PageMessageType =
  | typeof ContentMessageType.ScrollDown
  | typeof ContentMessageType.ScrollUp
  | typeof ContentMessageType.ScrollToTop
  | typeof ContentMessageType.ScrollToBottom
  | typeof ContentMessageType.GetScrollPosition
  | typeof ContentMessageType.GetVisibleElements
  | typeof ContentMessageType.ScrollToFirstVisible
  | typeof ContentMessageType.GetPageMetrics
  | typeof ContentMessageType.GetHeaderInfo;

export const pageHandlers: ContentMessageHandlers<PageMessageType> = {
  [ContentMessageType.ScrollDown]: ({ message, respondOk }) => {
    if (message.convertSticky !== false) convertAndTrackStickyElements();
    const result = scrollDown(message.amount);
    respondOk({ result });
  },
  [ContentMessageType.ScrollUp]: ({ message, respondOk }) => {
    if (message.convertSticky !== false) convertAndTrackStickyElements();
    const result = scrollUp(message.amount);
    respondOk({ result });
  },
  [ContentMessageType.ScrollToTop]: ({ message, respondOk }) => {
    if (message.convertSticky !== false) convertAndTrackStickyElements();
    scrollToTop();
    respondOk();
  },
  [ContentMessageType.ScrollToBottom]: ({ message, respondOk }) => {
    if (message.convertSticky !== false) convertAndTrackStickyElements();
    const result = scrollToBottom();
    respondOk({ result });
  },
  [ContentMessageType.GetScrollPosition]: ({ respondOk }) => {
    const position = {
      x: window.scrollX || window.pageXOffset || 0,
      y: window.scrollY || window.pageYOffset || 0,
    };
    respondOk({ position });
  },
  [ContentMessageType.GetVisibleElements]: ({ respondOk }) => {
    const elements = getVisibleElements();
    respondOk({ elements });
  },
  [ContentMessageType.ScrollToFirstVisible]: ({ message, respondOk }) => {
    // The wire payload is a VisibleElementsPayload object; the shared message type is looser.
    const result = scrollToFirstVisible(
      message.elements as unknown as Parameters<typeof scrollToFirstVisible>[0]
    );
    respondOk({ result });
  },
  [ContentMessageType.GetPageMetrics]: ({ respondOk }) => {
    const metrics = getPageMetrics();
    respondOk({ metrics });
  },
  [ContentMessageType.GetHeaderInfo]: ({ respondOk }) => {
    const headerInfo = detectFixedHeader();
    respondOk({ headerInfo });
  },
};
