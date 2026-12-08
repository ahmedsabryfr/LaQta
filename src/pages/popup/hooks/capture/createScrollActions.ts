// Popup actions that scroll the active tab.
import { ContentMessageType } from '@/shared/messageTypes';
import { sendTabMessageWithTimeout } from '@/shared/messaging';
import type { MessageResponse } from '@/types/messages';
import type { CaptureContext } from './captureContext';
import { QUICK_TIMEOUT_MS } from './captureContext';

export const createScrollActions = ({ reportError }: CaptureContext) => {
  const handleScrollUp = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id == null) {
        console.error('No active tab found');
        return;
      }

      const response = await sendTabMessageWithTimeout<MessageResponse>(
        tab.id,
        {
          type: ContentMessageType.ScrollUp,
          amount: 600,
          convertSticky: true, // Convert sticky elements during scroll
        },
        { timeoutMs: QUICK_TIMEOUT_MS, source: 'ui' }
      );

      if (!(response && response.ok)) {
        console.warn('Scroll up response not ok:', response);
      }
    } catch (error) {
      console.error('Error scrolling up:', error);
      reportError(error, 'Scroll failed.', 'MESSAGE_TIMEOUT');
    }
  };

  const handleScrollToTop = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id == null) return;

      await sendTabMessageWithTimeout<MessageResponse>(
        tab.id,
        { type: ContentMessageType.ScrollToTop },
        { timeoutMs: QUICK_TIMEOUT_MS, source: 'ui' }
      );
    } catch (error) {
      console.error('Error scrolling to top:', error);
      reportError(error, 'Scroll failed.', 'MESSAGE_TIMEOUT');
    }
  };

  const handleScrollToBottom = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id == null) return;

      await sendTabMessageWithTimeout<MessageResponse>(
        tab.id,
        { type: ContentMessageType.ScrollToBottom },
        { timeoutMs: QUICK_TIMEOUT_MS, source: 'ui' }
      );
    } catch (error) {
      console.error('Error scrolling to bottom:', error);
      reportError(error, 'Scroll failed.', 'MESSAGE_TIMEOUT');
    }
  };

  return {
    handleScrollUp,
    handleScrollToTop,
    handleScrollToBottom,
  };
};
