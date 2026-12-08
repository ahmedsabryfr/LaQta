import { ContentScriptError, MessagingError, toLaqtaError } from '@/errors/laqtaErrors';
import type { ErrorSource } from '@/types/errors';

const DEFAULT_TIMEOUT_MS = 15000;

const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number,
  onTimeout: () => Error
): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timeoutId = setTimeout(() => reject(onTimeout()), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

const messageIncludes = (message: string, fragments: string[]): boolean =>
  fragments.some((fragment) => message.toLowerCase().includes(fragment.toLowerCase()));

const classifyMessagingError = (error: unknown, source: ErrorSource): Error => {
  const normalized = toLaqtaError(error, {
    code: 'UNKNOWN',
    userMessage: 'Something went wrong while communicating with the page.',
    severity: 'error',
    source,
  });

  const message = normalized.technicalMessage || normalized.message || '';

  if (
    messageIncludes(message, ['receiving end does not exist', 'could not establish connection'])
  ) {
    return new ContentScriptError({
      code: 'CONTENT_SCRIPT_UNAVAILABLE',
      userMessage: 'The page is not ready yet. Please refresh and try again.',
      technicalMessage: message,
      severity: 'warning',
      retryable: true,
      source,
    });
  }

  if (messageIncludes(message, ['message port closed', 'port closed'])) {
    return new MessagingError({
      code: 'MESSAGE_PORT_CLOSED',
      userMessage: 'The page stopped responding. Please try again.',
      technicalMessage: message,
      severity: 'warning',
      retryable: true,
      source,
    });
  }

  if (messageIncludes(message, ['timeout'])) {
    return new MessagingError({
      code: 'MESSAGE_TIMEOUT',
      userMessage: 'Timed out waiting for the page to respond.',
      technicalMessage: message,
      severity: 'warning',
      retryable: true,
      source,
    });
  }

  if (messageIncludes(message, ['datacloneerror', 'could not be cloned', 'serialization'])) {
    return new MessagingError({
      code: 'MESSAGE_SERIALIZATION_ERROR',
      userMessage: 'A messaging error occurred. Please try again.',
      technicalMessage: message,
      severity: 'error',
      retryable: true,
      source,
    });
  }

  return normalized;
};

export const sendRuntimeMessageWithTimeout = async <T>(
  message: unknown,
  options: { timeoutMs?: number; source?: ErrorSource } = {}
): Promise<T> => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const source = options.source ?? 'ui';
  try {
    const responsePromise = chrome.runtime.sendMessage(message) as Promise<T>;
    return await withTimeout(responsePromise, timeoutMs, () => {
      return new MessagingError({
        code: 'MESSAGE_TIMEOUT',
        userMessage: 'Timed out waiting for the extension to respond.',
        technicalMessage: `Runtime message timeout after ${timeoutMs}ms`,
        severity: 'warning',
        retryable: true,
        source,
      });
    });
  } catch (error) {
    throw classifyMessagingError(error, source);
  }
};

export const sendTabMessageWithTimeout = async <T>(
  tabId: number,
  message: unknown,
  options: { timeoutMs?: number; source?: ErrorSource } = {}
): Promise<T> => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const source = options.source ?? 'background';
  try {
    const responsePromise = chrome.tabs.sendMessage(tabId, message) as Promise<T>;
    return await withTimeout(responsePromise, timeoutMs, () => {
      return new MessagingError({
        code: 'MESSAGE_TIMEOUT',
        userMessage: 'Timed out waiting for the page to respond.',
        technicalMessage: `Tab message timeout after ${timeoutMs}ms`,
        severity: 'warning',
        retryable: true,
        source,
      });
    });
  } catch (error) {
    throw classifyMessagingError(error, source);
  }
};

export const safeSendResponse = <T>(sendResponse: (response: T) => void, response: T): void => {
  try {
    sendResponse(response);
  } catch (error) {
    const normalized = toLaqtaError(error, {
      code: 'MESSAGE_SERIALIZATION_ERROR',
      userMessage: 'Failed to serialize response.',
      technicalMessage: 'sendResponse serialization error',
      severity: 'error',
      source: 'background',
    });
    console.warn('Failed to send response:', normalized.technicalMessage);
  }
};
