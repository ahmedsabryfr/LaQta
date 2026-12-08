// Real device.ts + debuggerSession.ts against a mocked chrome.debugger, exercising the
// attach/detach lifecycle and error mapping end to end.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attachDebugger,
  detachDebugger,
  evalInPage,
  getCurrentViewportMetrics,
  isSelfDetach,
  readScrollPosition,
  restoreScrollPosition,
  sendDebuggerCommand,
  setDeviceMetrics,
} from '@/background/device';
import { withDebuggerSession } from '@/background/debuggerSession';
import { activeOperations, registerDebuggerDetachHandler } from '@/background/operations';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

let chromeMock: ChromeMock;
let commands: Array<{ method: string; params: Record<string, unknown> }>;

beforeEach(() => {
  chromeMock = installChromeMock();
  commands = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  chromeMock.debugger.sendCommand.mockImplementation(
    async (_t: unknown, method: string, params: Record<string, unknown>) => {
      commands.push({ method, params });
      if (method === 'Runtime.evaluate') {
        const expr = String(params.expression);
        if (expr.includes('scrollX')) return { result: { value: { x: 4, y: 0 } } };
        return { result: { value: undefined } };
      }
      return {};
    }
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const methods = () => commands.map((c) => c.method);

describe('attachDebugger', () => {
  it('attaches with the pinned protocol version and returns the target', async () => {
    await expect(attachDebugger(3)).resolves.toEqual({ tabId: 3 });
    expect(chromeMock.debugger.attach).toHaveBeenCalledWith({ tabId: 3 }, '1.3');
  });

  it.each([
    ['Another debugger is already attached to the tab', 'DEBUGGER_ALREADY_ATTACHED'],
    ['No tab with id: 3', 'TAB_CLOSED'],
    ['Cannot access a chrome:// URL', 'DEBUGGER_ATTACH_FAILED'],
    ['something odd', 'DEBUGGER_ATTACH_FAILED'],
  ])('maps the attach failure "%s" to %s', async (message, code) => {
    chromeMock.debugger.attach.mockRejectedValue(new Error(message));
    await expect(attachDebugger(3)).rejects.toMatchObject({ code });
  });
});

describe('detachDebugger', () => {
  it('marks the tab as a self-detach while detaching and clears the mark afterwards', async () => {
    let during = false;
    chromeMock.debugger.detach.mockImplementation(async () => {
      during = isSelfDetach(3);
    });
    await detachDebugger({ tabId: 3 });
    expect(during).toBe(true);
    expect(isSelfDetach(3)).toBe(false);
  });

  it('swallows detach errors (tab already gone) and still clears the mark', async () => {
    chromeMock.debugger.detach.mockRejectedValue(new Error('not attached'));
    await expect(detachDebugger({ tabId: 3 })).resolves.toBeUndefined();
    expect(isSelfDetach(3)).toBe(false);
  });
});

describe('sendDebuggerCommand and evalInPage', () => {
  it('maps protocol errors, keeping method and tab in the context', async () => {
    chromeMock.debugger.sendCommand.mockRejectedValue(new Error('Target closed'));
    await expect(sendDebuggerCommand({ tabId: 8 }, 'Page.enable')).rejects.toMatchObject({
      code: 'TAB_CLOSED',
    });
    chromeMock.debugger.sendCommand.mockRejectedValue(new Error('Renderer crashed'));
    await expect(sendDebuggerCommand({ tabId: 8 }, 'Page.enable')).rejects.toMatchObject({
      code: 'PAGE_CRASHED',
    });
    chromeMock.debugger.sendCommand.mockRejectedValue(new Error('weird'));
    await expect(sendDebuggerCommand({ tabId: 8 }, 'Page.enable')).rejects.toMatchObject({
      code: 'DEBUGGER_PROTOCOL_ERROR',
    });
  });

  it('evalInPage returns the value, and throws CAPTURE_FAILED on a page exception', async () => {
    chromeMock.debugger.sendCommand.mockImplementation(async (_t, method: string) =>
      method === 'Runtime.evaluate' ? { result: { value: 42 } } : {}
    );
    await expect(evalInPage({ tabId: 1 }, '6*7')).resolves.toBe(42);

    chromeMock.debugger.sendCommand.mockImplementation(async (_t, method: string) =>
      method === 'Runtime.evaluate'
        ? { exceptionDetails: { exception: { description: 'ReferenceError: x' } } }
        : {}
    );
    await expect(evalInPage({ tabId: 1 }, 'x')).rejects.toMatchObject({
      code: 'CAPTURE_FAILED',
      technicalMessage: expect.stringContaining('ReferenceError: x'),
    });
  });

  it('setDeviceMetrics hides scrollbars then overrides metrics with the DPR as deviceScaleFactor', async () => {
    await setDeviceMetrics({ tabId: 1 }, { width: 800, height: 600, scale: 2 });
    expect(methods()).toEqual([
      'Emulation.setScrollbarsHidden',
      'Emulation.setDeviceMetricsOverride',
    ]);
    expect(commands[1].params).toMatchObject({
      width: 800,
      height: 600,
      deviceScaleFactor: 2,
      mobile: false,
      screenWidth: 800,
      screenHeight: 600,
    });
  });
});

describe('scroll position helpers', () => {
  it('reads the scroll position', async () => {
    await expect(readScrollPosition({ tabId: 1 })).resolves.toEqual({ x: 4, y: 0 });
  });

  it('returns null for a malformed value or a failed read instead of throwing', async () => {
    chromeMock.debugger.sendCommand.mockImplementation(async (_t, method: string) =>
      method === 'Runtime.evaluate' ? { result: { value: { x: 'a' } } } : {}
    );
    await expect(readScrollPosition({ tabId: 1 })).resolves.toBeNull();
    chromeMock.debugger.sendCommand.mockRejectedValue(new Error('gone'));
    await expect(readScrollPosition({ tabId: 1 })).resolves.toBeNull();
  });

  it('restore is a no-op for null and swallows errors otherwise', async () => {
    await restoreScrollPosition({ tabId: 1 }, null);
    expect(commands).toHaveLength(0);
    chromeMock.debugger.sendCommand.mockRejectedValue(new Error('gone'));
    await expect(restoreScrollPosition({ tabId: 1 }, { x: 1, y: 2 })).resolves.toBeUndefined();
  });
});

describe('getCurrentViewportMetrics', () => {
  it('returns the page snapshot', async () => {
    chromeMock.scripting.executeScript.mockResolvedValue([{ result: { width: 1, height: 2 } }]);
    await expect(getCurrentViewportMetrics(1)).resolves.toEqual({ width: 1, height: 2 });
  });

  it('classifies a closed tab separately from other failures', async () => {
    chromeMock.scripting.executeScript.mockRejectedValue(new Error('No tab with id: 1'));
    await expect(getCurrentViewportMetrics(1)).rejects.toMatchObject({ code: 'TAB_CLOSED' });
    chromeMock.scripting.executeScript.mockRejectedValue(new Error('Cannot access contents'));
    await expect(getCurrentViewportMetrics(1)).rejects.toMatchObject({ code: 'CAPTURE_FAILED' });
  });
});

describe('withDebuggerSession lifecycle (real device layer)', () => {
  it('does not detach or run cleanup when attach itself fails', async () => {
    chromeMock.debugger.attach.mockRejectedValue(new Error('Another debugger is attached'));
    const run = vi.fn();
    await expect(withDebuggerSession(1, {}, run)).rejects.toMatchObject({
      code: 'DEBUGGER_ALREADY_ATTACHED',
    });
    expect(run).not.toHaveBeenCalled();
    expect(chromeMock.debugger.detach).not.toHaveBeenCalled();
    expect(commands).toHaveLength(0);
  });

  it('detaches when the Page domain cannot be enabled', async () => {
    chromeMock.debugger.sendCommand.mockImplementation(async (_t, method: string) => {
      commands.push({ method, params: {} });
      if (method === 'Page.enable') throw new Error('Target closed');
      return {};
    });
    const run = vi.fn();
    await expect(withDebuggerSession(1, {}, run)).rejects.toMatchObject({ code: 'TAB_CLOSED' });
    expect(run).not.toHaveBeenCalled();
    expect(chromeMock.debugger.detach).toHaveBeenCalledTimes(1);
  });

  it('on success: resets emulation, restores the saved scroll (x=4,y=0) after the reset, then detaches', async () => {
    const order: string[] = [];
    chromeMock.debugger.sendCommand.mockImplementation(
      async (_t, method: string, params: Record<string, unknown>) => {
        order.push(method === 'Runtime.evaluate' ? `eval:${String(params.expression)}` : method);
        if (method === 'Runtime.evaluate' && String(params.expression).includes('scrollX')) {
          return { result: { value: { x: 4, y: 0 } } };
        }
        return { result: {} };
      }
    );
    chromeMock.debugger.detach.mockImplementation(async () => {
      order.push('detach');
    });
    await expect(withDebuggerSession(1, {}, async () => 'ok')).resolves.toBe('ok');
    const resetAt = order.indexOf('Emulation.clearDeviceMetricsOverride');
    const restoreAt = order.findIndex((o) => o.startsWith('eval:window.scrollTo(4'));
    expect(resetAt).toBeGreaterThan(-1);
    expect(restoreAt).toBeGreaterThan(resetAt);
    expect(order[order.length - 1]).toBe('detach');
  });

  it('on callback failure: propagates the original error and still detaches', async () => {
    const boom = new Error('boom');
    await expect(
      withDebuggerSession(1, {}, async () => {
        throw boom;
      })
    ).rejects.toBe(boom);
    expect(methods()).toContain('Emulation.clearDeviceMetricsOverride');
    expect(chromeMock.debugger.detach).toHaveBeenCalledTimes(1);
  });

  it('a failing cleanup step does not mask the result or skip detach', async () => {
    chromeMock.debugger.sendCommand.mockImplementation(
      async (_t, method: string, p: { expression?: string }) => {
        if (method === 'Emulation.clearDeviceMetricsOverride') throw new Error('gone');
        if (method === 'Runtime.evaluate' && String(p.expression).includes('scrollTo')) {
          throw new Error('gone');
        }
        return { result: { value: { x: 0, y: 0 } } };
      }
    );
    await expect(withDebuggerSession(1, {}, async () => 'ok')).resolves.toBe('ok');
    expect(chromeMock.debugger.detach).toHaveBeenCalledTimes(1);
  });

  it('a throwing detach cannot fail the capture', async () => {
    chromeMock.debugger.detach.mockRejectedValue(new Error('already detached'));
    await expect(withDebuggerSession(1, {}, async () => 7)).resolves.toBe(7);
  });
});

describe('debugger detach handler', () => {
  it('cancels the active operation when something else detaches the debugger', () => {
    const onDetach = { addListener: vi.fn() };
    (chromeMock.debugger as unknown as Record<string, unknown>).onDetach = onDetach;
    registerDebuggerDetachHandler();
    const listener = onDetach.addListener.mock.calls[0][0] as (
      s: { tabId?: number },
      reason: string
    ) => void;

    const op = { cancelled: false, type: 'x' } as {
      cancelled: boolean;
      type: string;
      cancelReason?: string;
      detachReason?: string;
    };
    activeOperations.set(11, op);
    listener({ tabId: 99 }, 'canceled_by_user'); // unrelated tab
    listener({}, 'canceled_by_user'); // no tab
    expect(op.cancelled).toBe(false);
    listener({ tabId: 11 }, 'canceled_by_user');
    expect(op).toMatchObject({
      cancelled: true,
      cancelReason: 'debugger-detached',
      detachReason: 'canceled_by_user',
    });
    activeOperations.delete(11);
  });

  it('ignores the detach caused by our own cleanup', async () => {
    const onDetach = { addListener: vi.fn() };
    (chromeMock.debugger as unknown as Record<string, unknown>).onDetach = onDetach;
    registerDebuggerDetachHandler();
    const listener = onDetach.addListener.mock.calls[0][0] as (
      s: { tabId?: number },
      reason: string
    ) => void;
    const op = { cancelled: false, type: 'x' };
    activeOperations.set(12, op);
    chromeMock.debugger.detach.mockImplementation(async () => {
      listener({ tabId: 12 }, 'target_closed');
    });
    await detachDebugger({ tabId: 12 });
    expect(op.cancelled).toBe(false);
    activeOperations.delete(12);
  });
});
