// Operation lifecycle helpers
import { ExtensionError } from '@/errors/laqtaErrors';
import { isSelfDetach } from './device';

export interface ActiveOperation {
  cancelled: boolean;
  type: string;
  cancelReason?: string;
  detachReason?: string;
}

export const activeOperations = new Map<number, ActiveOperation>(); // tabId -> operation

export const checkCancellation = (tabId: number) => {
  const op = activeOperations.get(tabId);
  if (op && op.cancelled) {
    if (op.cancelReason === 'debugger-detached') {
      throw new ExtensionError({
        code: 'DEBUGGER_DISCONNECTED',
        userMessage: 'Capture stopped because the debugger was disconnected from the tab.',
        technicalMessage: `Operation ${op.type} stopped: debugger detached (${op.detachReason || 'unknown'})`,
        severity: 'warning',
        retryable: true,
        source: 'background',
      });
    }
    throw new ExtensionError({
      code: 'CAPTURE_CANCELLED',
      userMessage: 'Capture cancelled.',
      technicalMessage: `Operation ${op.type} cancelled by user`,
      severity: 'info',
      retryable: true,
      source: 'background',
    });
  }
};

/**
 * Registers an operation for a tab. Throws if one is already active so two
 * captures never interleave on the same tab. Returns a release function that
 * only removes this operation's own entry.
 */
export const beginOperation = (tabId: number, type: string) => {
  if (activeOperations.has(tabId)) {
    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage: 'A capture is already in progress on this tab.',
      technicalMessage: `Operation ${type} rejected: ${activeOperations.get(tabId)?.type} already active on tab ${tabId}`,
      severity: 'warning',
      retryable: true,
      source: 'background',
      context: { tabId, operation: type },
    });
  }
  const entry = { cancelled: false, type };
  activeOperations.set(tabId, entry);
  return () => {
    if (activeOperations.get(tabId) === entry) {
      activeOperations.delete(tabId);
    }
  };
};

/**
 * If the browser, DevTools or the user detaches the debugger mid-capture, mark the
 * tab's operation cancelled so the next checkCancellation stops the flow.
 */
export const registerDebuggerDetachHandler = (): void => {
  chrome.debugger.onDetach.addListener((source, reason) => {
    const tabId = source.tabId;
    if (tabId === undefined || isSelfDetach(tabId)) return;
    const op = activeOperations.get(tabId);
    if (op && !op.cancelled) {
      op.cancelled = true;
      op.cancelReason = 'debugger-detached';
      op.detachReason = reason;
    }
  });
};

export const withCancellation = async <T>(
  tabId: number,
  type: string,
  operation: () => Promise<T>
): Promise<T> => {
  const release = beginOperation(tabId, type);
  try {
    return await operation();
  } finally {
    release();
  }
};
