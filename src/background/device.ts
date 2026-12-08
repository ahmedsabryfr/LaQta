// Chrome debugger/device helpers
import { DebuggerError, ExtensionError } from '@/errors/laqtaErrors';
import type { ChromeDebuggerTarget, DeviceMetrics, ViewportMetrics } from '@/types/background';
import type { LaqtaErrorCode } from '@/types/errors';

type DebuggerErrorContext = {
  tabId?: number;
  method?: string;
  operation?: string;
};

type RuntimeEvaluateResponse = {
  result?: {
    value?: unknown;
  };
  exceptionDetails?: {
    text?: string;
    exception?: {
      description?: string;
      value?: unknown;
    };
  };
};

type ViewportSnapshot = ViewportMetrics & {
  documentWidth: number;
  documentHeight: number;
};

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error || 'Unknown debugger error');
};

export const delay = (ms: number): Promise<void> => new Promise((res) => setTimeout(res, ms));

const DEBUGGER_PROTOCOL_VERSION = '1.3';

const messageIncludes = (message: string, fragments: string[]): boolean =>
  fragments.some((fragment) => message.toLowerCase().includes(fragment.toLowerCase()));

const mapDebuggerError = (
  error: unknown,
  fallbackCode: LaqtaErrorCode = 'DEBUGGER_PROTOCOL_ERROR',
  context: DebuggerErrorContext = {}
): DebuggerError | ExtensionError => {
  const message = getErrorMessage(error);
  const errorContext = {
    tabId: context.tabId,
    method: context.method,
    operation: context.operation,
  };

  if (messageIncludes(message, ['another debugger', 'already attached'])) {
    return new DebuggerError({
      code: 'DEBUGGER_ALREADY_ATTACHED',
      userMessage: 'This tab is already being debugged by another tool.',
      technicalMessage: message,
      severity: 'warning',
      retryable: false,
      source: 'background',
      context: errorContext,
      cause: error,
    });
  }

  if (messageIncludes(message, ['no tab with id', 'target closed', 'no target', 'tab closed'])) {
    return new DebuggerError({
      code: 'TAB_CLOSED',
      userMessage: 'The tab was closed during capture.',
      technicalMessage: message,
      severity: 'warning',
      retryable: true,
      source: 'background',
      context: errorContext,
      cause: error,
    });
  }

  if (messageIncludes(message, ['crash', 'crashed'])) {
    return new DebuggerError({
      code: 'PAGE_CRASHED',
      userMessage: 'The page crashed during capture.',
      technicalMessage: message,
      severity: 'error',
      retryable: true,
      source: 'background',
      context: errorContext,
      cause: error,
    });
  }

  if (messageIncludes(message, ['cannot attach', 'cannot access', 'forbidden'])) {
    return new ExtensionError({
      code: 'DEBUGGER_ATTACH_FAILED',
      userMessage: 'Capture is not permitted on this page.',
      technicalMessage: message,
      severity: 'error',
      retryable: false,
      source: 'background',
      context: errorContext,
      cause: error,
    });
  }

  return new DebuggerError({
    code: fallbackCode,
    userMessage: 'Debugger communication failed.',
    technicalMessage: message,
    severity: 'error',
    retryable: true,
    source: 'background',
    context: errorContext,
    cause: error,
  });
};

export const attachDebugger = async (tabId: number): Promise<ChromeDebuggerTarget> => {
  const target: ChromeDebuggerTarget = { tabId };
  try {
    await chrome.debugger.attach(target, DEBUGGER_PROTOCOL_VERSION);
  } catch (e) {
    throw mapDebuggerError(e, 'DEBUGGER_ATTACH_FAILED', {
      tabId,
      operation: 'attachDebugger',
    });
  }
  return target;
};

// Tabs we are detaching from ourselves, so the onDetach listener can tell
// a deliberate cleanup from the browser/DevTools/user ending the session.
const selfDetachingTabs = new Set<number>();

export const isSelfDetach = (tabId: number | undefined): boolean =>
  tabId !== undefined && selfDetachingTabs.has(tabId);

export const detachDebugger = async (target: ChromeDebuggerTarget): Promise<void> => {
  if (target.tabId !== undefined) selfDetachingTabs.add(target.tabId);
  try {
    await chrome.debugger.detach(target);
  } catch (_) {
    // ignore
  } finally {
    if (target.tabId !== undefined) selfDetachingTabs.delete(target.tabId);
  }
};

export const ensurePageDomain = async (target: ChromeDebuggerTarget): Promise<void> => {
  await sendDebuggerCommand(target, 'Page.enable', {});
};

export const sendDebuggerCommand = async <T = Record<string, unknown>>(
  target: ChromeDebuggerTarget,
  method: string,
  params: object = {},
  context: DebuggerErrorContext = {}
): Promise<T> => {
  try {
    return (await chrome.debugger.sendCommand(target, method, params)) as T;
  } catch (error) {
    throw mapDebuggerError(error, 'DEBUGGER_PROTOCOL_ERROR', {
      tabId: target.tabId,
      method,
      operation: context.operation,
    });
  }
};

export const setDeviceMetrics = async (
  target: ChromeDebuggerTarget,
  { width, height, scale = 1, mobile = false }: DeviceMetrics
): Promise<void> => {
  await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', {
    hidden: true,
  });
  await sendDebuggerCommand(target, 'Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: scale,
    mobile,
    scale: 1,
    screenWidth: width,
    screenHeight: height,
    positionX: 0,
    positionY: 0,
  });
};

export const resetDeviceMetrics = async (target: ChromeDebuggerTarget): Promise<void> => {
  try {
    await sendDebuggerCommand(target, 'Emulation.clearDeviceMetricsOverride', {});
    await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', {
      hidden: false,
    });
  } catch (_) {
    // ignore
  }
};

export const evalInPage = async (
  target: ChromeDebuggerTarget,
  expression: string
): Promise<unknown> => {
  await sendDebuggerCommand(target, 'Runtime.enable', {});
  const result = await sendDebuggerCommand<RuntimeEvaluateResponse>(target, 'Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    const details = result.exceptionDetails;
    const description =
      details.exception?.description ||
      (details.exception?.value != null ? String(details.exception.value) : '') ||
      details.text ||
      'Unknown page script error';
    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage: 'The page rejected a capture step. Reload it and try again.',
      technicalMessage: `Runtime.evaluate threw: ${description}`,
      severity: 'error',
      retryable: true,
      source: 'background',
      context: { tabId: target.tabId, operation: 'evalInPage' },
    });
  }
  return result.result?.value;
};

export interface ScrollPosition {
  x: number;
  y: number;
}

export const readScrollPosition = async (
  target: ChromeDebuggerTarget
): Promise<ScrollPosition | null> => {
  try {
    const value = (await evalInPage(
      target,
      '({ x: window.scrollX || 0, y: window.scrollY || 0 })'
    )) as Partial<ScrollPosition> | undefined;
    const x = Number(value?.x);
    const y = Number(value?.y);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  } catch (error) {
    console.warn('Could not read scroll position:', getErrorMessage(error));
    return null;
  }
};

export const restoreScrollPosition = async (
  target: ChromeDebuggerTarget,
  position: ScrollPosition | null
): Promise<void> => {
  if (!position) return;
  try {
    await evalInPage(target, `window.scrollTo(${position.x}, ${position.y})`);
  } catch (error) {
    console.warn('Could not restore scroll position:', getErrorMessage(error));
  }
};

export const getCurrentViewportMetrics = async (
  tabId: number
): Promise<ViewportSnapshot | null> => {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        return {
          width: window.innerWidth,
          height: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio || 1,
          scrollX: window.scrollX || window.pageXOffset || 0,
          scrollY: window.scrollY || window.pageYOffset || 0,
          documentWidth: Math.max(
            document.documentElement.scrollWidth,
            document.documentElement.offsetWidth,
            document.documentElement.clientWidth,
            document.body ? document.body.scrollWidth : 0,
            document.body ? document.body.offsetWidth : 0
          ),
          documentHeight: Math.max(
            document.documentElement.scrollHeight,
            document.documentElement.offsetHeight,
            document.documentElement.clientHeight,
            document.body ? document.body.scrollHeight : 0,
            document.body ? document.body.offsetHeight : 0
          ),
        };
      },
    });
    return res?.result || null;
  } catch (error) {
    const message = getErrorMessage(error);
    if (
      messageIncludes(message, [
        'no tab with id',
        'tab was closed',
        'frame was removed',
        'tab closed',
      ])
    ) {
      throw new ExtensionError({
        code: 'TAB_CLOSED',
        userMessage: 'The tab was closed before capture could start.',
        technicalMessage: message,
        severity: 'warning',
        retryable: true,
        source: 'background',
        context: { tabId, operation: 'getCurrentViewportMetrics' },
        cause: error,
      });
    }

    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage: 'Could not read the page size. Capture may not be permitted on this page.',
      technicalMessage: message,
      severity: 'error',
      retryable: true,
      source: 'background',
      context: { tabId, operation: 'getCurrentViewportMetrics' },
      cause: error,
    });
  }
};
