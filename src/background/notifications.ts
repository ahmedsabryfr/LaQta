import { ContentMessageType } from '@/shared/messageTypes';
import type { ToastOptions } from '@/types/background';
import { sendTabMessageWithTimeout } from '@/shared/messaging';

// Simple toast helper (delegates to content script)
export const showToastOnPage = async (tabId: number, options: ToastOptions): Promise<void> => {
  const { message, variant = 'success', duration = 2600 } = options;
  if (!tabId || !message) return;
  try {
    await sendTabMessageWithTimeout(
      tabId,
      {
        type: ContentMessageType.ShowToast,
        message,
        variant,
        duration,
      },
      { timeoutMs: 4000, source: 'background' }
    );
  } catch {
    // Toast is best-effort.
  }
};
