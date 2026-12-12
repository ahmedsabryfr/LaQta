import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ContentScriptError,
  DebuggerError,
  ExtensionError,
  LaqtaError,
  isErrorPayload,
  toErrorPayload,
  toLaqtaError,
} from '@/errors/laqtaErrors';
import {
  safeSendResponse,
  sendRuntimeMessageWithTimeout,
  sendTabMessageWithTimeout,
} from '@/shared/messaging';
import { ContentMessageType } from '@/shared/messageTypes';
import {
  editSelectedRegion,
  selectAreaRect,
  selectElementRect,
  selectSectionElement,
} from '@/background/selection';
import { checkForMobileSimulator } from '@/pages/popup/lib/chromeUtils';
import {
  getBreakpointSource,
  getCaptureMode,
  isEffectiveBreakpointMode,
} from '@/pages/popup/lib/modeUtils';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

let chromeMock: ChromeMock;
beforeEach(() => {
  chromeMock = installChromeMock();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('error normalization', () => {
  const opts = {
    code: 'CAPTURE_FAILED' as const,
    userMessage: 'Nope',
    technicalMessage: 'tech',
    severity: 'warning' as const,
    retryable: true,
    source: 'background' as const,
  };

  it('subclasses keep their name and defaults', () => {
    const err = new DebuggerError({ code: 'TAB_CLOSED', userMessage: 'x' });
    expect(err).toBeInstanceOf(LaqtaError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('DebuggerError');
    expect(err.severity).toBe('error');
    expect(err.retryable).toBe(false);
    expect(err.message).toBe('x');
  });

  it('drops non-primitive context values so payloads stay serializable', () => {
    const err = new ExtensionError({
      ...opts,
      context: { a: 1, b: 'x', c: true, d: null, e: undefined, f: { nested: 1 } as never },
    });
    expect(err.context).toEqual({ a: 1, b: 'x', c: true, d: null });
    expect(new ExtensionError({ ...opts, context: { e: undefined } }).context).toBeUndefined();
  });

  it('toPayload is JSON-serializable and carries the cause message', () => {
    const payload = new ExtensionError({ ...opts, cause: new Error('root cause') }).toPayload('ui');
    expect(payload.source).toBe('ui');
    expect(payload.cause).toBe('root cause');
    expect(() => JSON.stringify(payload)).not.toThrow();
  });

  it('wraps a plain Error with the fallback code and keeps the technical message', () => {
    const err = toLaqtaError(new Error('kaput'), { code: 'CAPTURE_FAILED', userMessage: 'Oops' });
    expect(err.code).toBe('CAPTURE_FAILED');
    expect(err.userMessage).toBe('Oops');
    expect(err.technicalMessage).toBe('kaput');
  });

  it.each([
    ['a string', 'plain text', 'plain text'],
    ['null', null, 'Unknown error'],
    ['an object', { a: 1 }, '{"a":1}'],
  ])('wraps %s', (_n, input, expected) => {
    expect(toLaqtaError(input).technicalMessage).toBe(expected);
  });

  it('wraps an unserializable (circular) object without throwing', () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(() => toLaqtaError(loop)).not.toThrow();
  });

  it('recognizes error payloads on the wire and rebuilds an error from them', () => {
    const payload = new ExtensionError(opts).toPayload();
    expect(isErrorPayload(payload)).toBe(true);
    expect(isErrorPayload(new Error('x'))).toBe(false);
    expect(isErrorPayload(null)).toBe(false);
    expect(isErrorPayload('code')).toBe(false);
    const rebuilt = toLaqtaError(payload);
    expect(rebuilt.code).toBe('CAPTURE_FAILED');
    expect(rebuilt.userMessage).toBe('Nope');
    expect(rebuilt.retryable).toBe(true);
  });

  it('toErrorPayload keeps the original code/message for structured errors and applies the source', () => {
    const payload = toErrorPayload(new ContentScriptError(opts), 'content');
    expect(payload).toMatchObject({
      code: 'CAPTURE_FAILED',
      userMessage: 'Nope',
      source: 'content',
    });
    expect(typeof payload.timestamp).toBe('number');
  });

  it('toErrorPayload uses the fallback for unknown errors', () => {
    const payload = toErrorPayload(new Error('boom'), 'background', {
      code: 'CAPTURE_FAILED',
      userMessage: 'Capture failed.',
      severity: 'warning',
    });
    expect(payload).toMatchObject({
      code: 'CAPTURE_FAILED',
      userMessage: 'Capture failed.',
      severity: 'warning',
      technicalMessage: 'boom',
      source: 'background',
    });
  });

  it('toErrorPayload defaults to UNKNOWN with no fallback', () => {
    expect(toErrorPayload('weird').code).toBe('UNKNOWN');
  });
});

describe('sendTabMessageWithTimeout / sendRuntimeMessageWithTimeout', () => {
  it('resolves with the response', async () => {
    chromeMock.tabs.sendMessage.mockResolvedValue({ ok: true });
    await expect(sendTabMessageWithTimeout(1, { type: 'x' })).resolves.toEqual({ ok: true });
    chromeMock.runtime.sendMessage.mockResolvedValue({ ok: 2 });
    await expect(sendRuntimeMessageWithTimeout({ type: 'x' })).resolves.toEqual({ ok: 2 });
  });

  it('times out with MESSAGE_TIMEOUT and does not leave the timer pending on success', async () => {
    vi.useFakeTimers();
    chromeMock.tabs.sendMessage.mockReturnValue(new Promise(() => undefined));
    const pending = sendTabMessageWithTimeout(1, { type: 'x' }, { timeoutMs: 100 });
    const assertion = expect(pending).rejects.toMatchObject({
      code: 'MESSAGE_TIMEOUT',
      retryable: true,
    });
    await vi.advanceTimersByTimeAsync(101);
    await assertion;

    chromeMock.tabs.sendMessage.mockResolvedValue({ ok: true });
    await sendTabMessageWithTimeout(1, { type: 'x' }, { timeoutMs: 100 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('runtime timeout reports MESSAGE_TIMEOUT too', async () => {
    vi.useFakeTimers();
    chromeMock.runtime.sendMessage.mockReturnValue(new Promise(() => undefined));
    const assertion = expect(
      sendRuntimeMessageWithTimeout({ type: 'x' }, { timeoutMs: 50 })
    ).rejects.toMatchObject({ code: 'MESSAGE_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(60);
    await assertion;
  });

  it.each([
    ['Could not establish connection. Receiving end does not exist.', 'CONTENT_SCRIPT_UNAVAILABLE'],
    ['The message port closed before a response was received.', 'MESSAGE_PORT_CLOSED'],
    ['DataCloneError: could not be cloned', 'MESSAGE_SERIALIZATION_ERROR'],
    ['totally unexpected', 'UNKNOWN'],
  ])('classifies the browser error "%s" as %s', async (message, code) => {
    chromeMock.tabs.sendMessage.mockRejectedValue(new Error(message));
    await expect(sendTabMessageWithTimeout(1, {})).rejects.toMatchObject({ code });
  });

  it('safeSendResponse never throws when the channel is gone', () => {
    expect(() =>
      safeSendResponse(
        () => {
          throw new Error('port closed');
        },
        { ok: true }
      )
    ).not.toThrow();
  });
});

describe('background selection helpers', () => {
  const types = [
    [selectElementRect, ContentMessageType.SelectElementRect],
    [selectAreaRect, ContentMessageType.SelectAreaRect],
    [selectSectionElement, ContentMessageType.SelectSectionElement],
  ] as const;

  it.each(types)('%o sends the right message and returns the result', async (fn, type) => {
    chromeMock.tabs.sendMessage.mockResolvedValue({ ok: true, result: { x: 1 } });
    await expect(fn(5)).resolves.toEqual({ x: 1 });
    expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(5, { type });
  });

  it.each(types)(
    '%o returns null for a cancelled selection and does not clear overlays',
    async (fn) => {
      chromeMock.tabs.sendMessage.mockResolvedValue({ ok: true, result: null });
      await expect(fn(5)).resolves.toBeNull();
      expect(chromeMock.tabs.sendMessage).toHaveBeenCalledTimes(1);
    }
  );

  it.each(types)(
    '%o clears overlays and rethrows when the content script reports an error',
    async (fn) => {
      chromeMock.tabs.sendMessage
        .mockResolvedValueOnce({
          ok: false,
          error: {
            code: 'INVALID_MESSAGE',
            userMessage: 'bad',
            severity: 'warning',
            retryable: false,
          },
        })
        .mockResolvedValueOnce({ ok: true });
      await expect(fn(5)).rejects.toMatchObject({ code: 'INVALID_MESSAGE', userMessage: 'bad' });
      expect(chromeMock.tabs.sendMessage.mock.calls[1][1]).toEqual({
        type: ContentMessageType.ClearSelectionOverlays,
      });
    }
  );

  it('maps a string or missing error to CONTENT_SCRIPT_UNAVAILABLE', async () => {
    chromeMock.tabs.sendMessage.mockResolvedValue({ ok: false, error: 'boom' });
    await expect(selectAreaRect(5)).rejects.toMatchObject({
      code: 'CONTENT_SCRIPT_UNAVAILABLE',
      technicalMessage: 'boom',
    });
    chromeMock.tabs.sendMessage.mockResolvedValue(undefined);
    await expect(selectAreaRect(5)).rejects.toMatchObject({ code: 'CONTENT_SCRIPT_UNAVAILABLE' });
  });

  it('a failing overlay cleanup does not mask the original error', async () => {
    chromeMock.tabs.sendMessage
      .mockRejectedValueOnce(new Error('Receiving end does not exist'))
      .mockRejectedValueOnce(new Error('cleanup also failed'));
    await expect(selectAreaRect(5)).rejects.toMatchObject({ code: 'CONTENT_SCRIPT_UNAVAILABLE' });
  });

  it('editSelectedRegion forwards the rect and defaults allowEdit to true', async () => {
    chromeMock.tabs.sendMessage.mockResolvedValue({
      ok: true,
      result: { rect: {}, action: 'copy' },
    });
    const rect = { x: 1, y: 2, width: 3, height: 4 };
    await editSelectedRegion(5, rect);
    expect(chromeMock.tabs.sendMessage.mock.calls[0][1]).toEqual({
      type: ContentMessageType.EditRegion,
      rect,
      allowEdit: true,
    });
    await editSelectedRegion(5, rect, { allowEdit: false });
    expect(chromeMock.tabs.sendMessage.mock.calls[1][1].allowEdit).toBe(false);
  });
});

describe('mode helpers and mobile simulator check', () => {
  it('normalizes unknown capture modes and breakpoint sources', () => {
    expect(getCaptureMode({ captureMode: 'breakpoint' })).toBe('breakpoint');
    expect(getCaptureMode({ captureMode: 'junk' as never })).toBe('single');
    expect(getBreakpointSource({ breakpointSource: 'bootstrap' })).toBe('bootstrap');
    expect(getBreakpointSource({ breakpointSource: 'custom' })).toBe('custom');
    expect(getBreakpointSource({ breakpointSource: 'junk' as never })).toBe('tailwind');
  });

  it('breakpoint mode needs both the setting and the UI mode', () => {
    expect(
      isEffectiveBreakpointMode({ enableBreakpointMode: true }, { captureMode: 'breakpoint' })
    ).toBe(true);
    expect(
      isEffectiveBreakpointMode({ enableBreakpointMode: false }, { captureMode: 'breakpoint' })
    ).toBe(false);
    expect(
      isEffectiveBreakpointMode({ enableBreakpointMode: true }, { captureMode: 'single' })
    ).toBe(false);
  });

  it('checkForMobileSimulator is false without an active tab or on script failure', async () => {
    chromeMock.tabs.query.mockResolvedValue([]);
    await expect(checkForMobileSimulator()).resolves.toBe(false);
    chromeMock.tabs.query.mockResolvedValue([{ id: 3 }]);
    chromeMock.scripting.executeScript.mockRejectedValue(new Error('Cannot access'));
    await expect(checkForMobileSimulator()).resolves.toBe(false);
  });

  it('checkForMobileSimulator returns the page result', async () => {
    chromeMock.tabs.query.mockResolvedValue([{ id: 3 }]);
    chromeMock.scripting.executeScript.mockResolvedValue([{ result: true }]);
    await expect(checkForMobileSimulator()).resolves.toBe(true);
  });
});
