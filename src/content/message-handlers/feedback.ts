// Handlers for on-page capture feedback (flash, toast).

import { ContentMessageType } from '@/shared/messageTypes';
import type { ToastOptions } from '@/types/background';
import { flash, showToast } from '../notifications';
import type { ContentMessageHandlers } from './types';

export const feedbackHandlers: ContentMessageHandlers<
  typeof ContentMessageType.Flash | typeof ContentMessageType.ShowToast
> = {
  [ContentMessageType.Flash]: ({ respondOk }) => {
    flash();
    respondOk();
  },
  [ContentMessageType.ShowToast]: ({ message, respondOk }) => {
    showToast({
      message: message.message,
      variant: message.variant as ToastOptions['variant'],
      duration: message.duration,
    });
    respondOk();
  },
};
