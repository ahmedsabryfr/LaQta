import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundMessageType, ContentMessageType } from '@/shared/messageTypes';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

const c = vi.hoisted(() => ({
  convertAndTrackStickyElements: vi.fn(() => [{ id: 'a' }, { id: 'b' }]),
  restoreTrackedAndExplicit: vi.fn(),
  restoreTrackedIfAny: vi.fn(),
  scrollDown: vi.fn(() => ({ scrolled: 100 })),
  scrollUp: vi.fn(() => ({ scrolled: -100 })),
  scrollToTop: vi.fn(),
  scrollToBottom: vi.fn(() => ({ atBottom: true })),
  getPageMetrics: vi.fn(() => ({ totalHeight: 5000 })),
  getVisibleElements: vi.fn(() => ({ elements: [] })),
  scrollToFirstVisible: vi.fn(() => ({ ok: 1 })),
  detectFixedHeader: vi.fn(() => ({ height: 64 })),
  flash: vi.fn(),
  showToast: vi.fn(),
  clearMarkedSection: vi.fn(),
  findMarkedSection: vi.fn(() => ({ found: true })),
  scrollToMarkedSection: vi.fn(() => ({ ok: true })),
  selectSectionElement: vi.fn(async () => ({ sectionId: 's' })),
  selectElementRect: vi.fn(async () => ({ x: 1, y: 2, width: 3, height: 4 })),
  selectAreaRect: vi.fn(async () => null),
  editSelectedRegion: vi.fn(async () => ({ rect: { x: 0, y: 0, width: 1, height: 1 } })),
  clearSelectionOverlays: vi.fn(),
}));

vi.mock('@/content/convertedElements', () => ({
  convertAndTrackStickyElements: c.convertAndTrackStickyElements,
  restoreTrackedAndExplicit: c.restoreTrackedAndExplicit,
  restoreTrackedIfAny: c.restoreTrackedIfAny,
}));
vi.mock('@/content/scroll', () => ({
  scrollDown: c.scrollDown,
  scrollUp: c.scrollUp,
  scrollToTop: c.scrollToTop,
  scrollToBottom: c.scrollToBottom,
  getPageMetrics: c.getPageMetrics,
  scrollDownWithSticky: vi.fn(),
  scrollUpWithSticky: vi.fn(),
}));
vi.mock('@/content/visibleElements', () => ({
  getVisibleElements: c.getVisibleElements,
  scrollToFirstVisible: c.scrollToFirstVisible,
}));
vi.mock('@/content/utils', () => ({ detectFixedHeader: c.detectFixedHeader }));
vi.mock('@/content/notifications', () => ({ flash: c.flash, showToast: c.showToast }));
vi.mock('@/content/section', () => ({
  clearMarkedSection: c.clearMarkedSection,
  findMarkedSection: c.findMarkedSection,
  scrollToMarkedSection: c.scrollToMarkedSection,
}));
vi.mock('@/content/sticky', () => ({
  convertStickyElements: vi.fn(),
  restoreConvertedElements: vi.fn(),
}));
vi.mock('@/content/selection/index', () => ({
  selectSectionElement: c.selectSectionElement,
  selectElementRect: c.selectElementRect,
  selectAreaRect: c.selectAreaRect,
  editSelectedRegion: c.editSelectedRegion,
}));
vi.mock('@/content/selection/cleanup', () => ({
  clearSelectionOverlays: c.clearSelectionOverlays,
}));

import { contentMessageHandlers } from '@/content/message-handlers';
import {
  exposeUtilities,
  registerMessageHandlers,
  setupCleanupListeners,
} from '@/content/messages';

let chromeMock: ChromeMock;

const send = async (message: unknown) => {
  const listener = chromeMock.runtime.onMessage.listeners[0];
  const sendResponse = vi.fn();
  const keepOpen = listener(message, {}, sendResponse);
  await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
  return { keepOpen, response: sendResponse.mock.calls[0][0], sendResponse };
};

beforeEach(() => {
  chromeMock = installChromeMock();
  Object.values(c).forEach((fn) => fn.mockClear());
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  registerMessageHandlers();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('content handler registry', () => {
  it('has a handler for every ContentMessageType', () => {
    for (const type of Object.values(ContentMessageType)) {
      expect(contentMessageHandlers.has(type), type).toBe(true);
    }
    expect(contentMessageHandlers.size).toBe(Object.values(ContentMessageType).length);
  });
});

describe('content message listener', () => {
  it('keeps the channel open for every message', async () => {
    const { keepOpen } = await send({ type: ContentMessageType.GetPageMetrics });
    expect(keepOpen).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'scroll'],
    ['a number', 42],
  ])('rejects %s as INVALID_MESSAGE', async (_l, message) => {
    const { response } = await send(message);
    expect(response.ok).toBe(false);
    expect(response.error.code).toBe('INVALID_MESSAGE');
  });

  it.each([{ type: 'nope' }, {}, { type: undefined }])(
    'rejects unknown or missing type %j without running any handler',
    async (message) => {
      const { response } = await send(message);
      expect(response.error.code).toBe('INVALID_MESSAGE');
      expect(c.scrollToTop).not.toHaveBeenCalled();
      expect(c.convertAndTrackStickyElements).not.toHaveBeenCalled();
    }
  );

  it('does not resolve inherited object keys as handlers', async () => {
    for (const type of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      const { response } = await send({ type });
      expect(response.error.code).toBe('INVALID_MESSAGE');
    }
  });

  it('turns a synchronous handler throw into an error response', async () => {
    c.getPageMetrics.mockImplementationOnce(() => {
      throw new Error('layout thrashed');
    });
    const { response } = await send({ type: ContentMessageType.GetPageMetrics });
    expect(response.ok).toBe(false);
    expect(response.error.code).toBeTruthy();
  });

  it('turns an async handler rejection into an error response', async () => {
    c.selectAreaRect.mockRejectedValueOnce(new Error('overlay failed'));
    const { response } = await send({ type: ContentMessageType.SelectAreaRect });
    expect(response.ok).toBe(false);
  });

  it('survives a response that cannot be serialized', async () => {
    const listener = chromeMock.runtime.onMessage.listeners[0];
    const sendResponse = vi.fn(() => {
      throw new Error('could not be cloned');
    });
    listener({ type: ContentMessageType.GetPageMetrics }, {}, sendResponse);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
  });
});

describe('content handlers', () => {
  it('Flash flashes and ShowToast maps the message fields', async () => {
    expect((await send({ type: ContentMessageType.Flash })).response).toEqual({ ok: true });
    expect(c.flash).toHaveBeenCalledTimes(1);

    await send({
      type: ContentMessageType.ShowToast,
      message: 'Saved',
      variant: 'success',
      duration: 1500,
    });
    expect(c.showToast).toHaveBeenCalledWith({
      message: 'Saved',
      variant: 'success',
      duration: 1500,
    });
  });

  it.each([
    [ContentMessageType.ScrollDown, 'scrollDown'],
    [ContentMessageType.ScrollUp, 'scrollUp'],
    [ContentMessageType.ScrollToTop, 'scrollToTop'],
    [ContentMessageType.ScrollToBottom, 'scrollToBottom'],
  ] as const)('%s converts sticky elements unless convertSticky is false', async (type, fn) => {
    await send({ type, amount: 200 });
    expect(c.convertAndTrackStickyElements).toHaveBeenCalledTimes(1);
    expect(c[fn]).toHaveBeenCalled();

    c.convertAndTrackStickyElements.mockClear();
    await send({ type, amount: 200, convertSticky: false });
    expect(c.convertAndTrackStickyElements).not.toHaveBeenCalled();
  });

  it('ScrollDown forwards the amount and returns the result', async () => {
    const { response } = await send({ type: ContentMessageType.ScrollDown, amount: 250 });
    expect(c.scrollDown).toHaveBeenCalledWith(250);
    expect(response).toEqual({ ok: true, result: { scrolled: 100 } });
  });

  it('GetScrollPosition prefers scrollX/Y, then pageOffset, then 0', async () => {
    vi.stubGlobal('window', { scrollX: 0, scrollY: 0, pageXOffset: 7, pageYOffset: 9 });
    expect((await send({ type: ContentMessageType.GetScrollPosition })).response.position).toEqual({
      x: 7,
      y: 9,
    });
    vi.stubGlobal('window', { scrollX: 3, scrollY: 4 });
    expect((await send({ type: ContentMessageType.GetScrollPosition })).response.position).toEqual({
      x: 3,
      y: 4,
    });
    vi.stubGlobal('window', {});
    expect((await send({ type: ContentMessageType.GetScrollPosition })).response.position).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('page info handlers wrap their results', async () => {
    expect((await send({ type: ContentMessageType.GetPageMetrics })).response).toEqual({
      ok: true,
      metrics: { totalHeight: 5000 },
    });
    expect((await send({ type: ContentMessageType.GetHeaderInfo })).response).toEqual({
      ok: true,
      headerInfo: { height: 64 },
    });
    expect((await send({ type: ContentMessageType.GetVisibleElements })).response.elements).toEqual(
      {
        elements: [],
      }
    );
  });

  it('ConvertStickyElements returns the converted list and its count', async () => {
    const { response } = await send({ type: ContentMessageType.ConvertStickyElements });
    expect(response).toEqual({
      ok: true,
      result: [{ id: 'a' }, { id: 'b' }],
      convertedCount: 2,
    });
  });

  it('RestoreStickyElements passes the explicit list through (and tolerates none)', async () => {
    await send({
      type: ContentMessageType.RestoreStickyElements,
      convertedElements: [{ id: 'a' }],
    });
    expect(c.restoreTrackedAndExplicit).toHaveBeenLastCalledWith([{ id: 'a' }]);
    await send({ type: ContentMessageType.RestoreStickyElements });
    expect(c.restoreTrackedAndExplicit).toHaveBeenLastCalledWith(undefined);
  });

  it('EditRegion without a rect is a warning-level INVALID_MESSAGE and opens nothing', async () => {
    const { response } = await send({ type: ContentMessageType.EditRegion });
    expect(response.error).toMatchObject({ code: 'INVALID_MESSAGE', severity: 'warning' });
    expect(c.editSelectedRegion).not.toHaveBeenCalled();
  });

  it('EditRegion allows annotate unless explicitly disabled', async () => {
    const rect = { x: 1, y: 2, width: 3, height: 4 };
    await send({ type: ContentMessageType.EditRegion, rect });
    expect(c.editSelectedRegion).toHaveBeenLastCalledWith(rect, { allowEdit: true });
    await send({ type: ContentMessageType.EditRegion, rect, allowEdit: false });
    expect(c.editSelectedRegion).toHaveBeenLastCalledWith(rect, { allowEdit: false });
  });

  it('selection handlers await the interactive result, including a cancelled (null) one', async () => {
    expect((await send({ type: ContentMessageType.SelectAreaRect })).response).toEqual({
      ok: true,
      result: null,
    });
    expect((await send({ type: ContentMessageType.SelectElementRect })).response.result).toEqual({
      x: 1,
      y: 2,
      width: 3,
      height: 4,
    });
    expect((await send({ type: ContentMessageType.SelectSectionElement })).response.result).toEqual(
      {
        sectionId: 's',
      }
    );
  });

  it('section marker and overlay handlers call through', async () => {
    await send({ type: ContentMessageType.ClearSelectionOverlays });
    await send({ type: ContentMessageType.ClearSectionMarker });
    expect(c.clearSelectionOverlays).toHaveBeenCalled();
    expect(c.clearMarkedSection).toHaveBeenCalled();
    expect((await send({ type: ContentMessageType.FindMarkedSection })).response.result).toEqual({
      found: true,
    });
    expect(
      (await send({ type: ContentMessageType.ScrollToMarkedSection })).response.result
    ).toEqual({
      ok: true,
    });
  });
});

describe('page-level listeners', () => {
  const setupWindow = () => {
    const listeners: Record<string, Array<(e: unknown) => void>> = {};
    vi.stubGlobal('window', {
      addEventListener: (name: string, fn: (e: unknown) => void) => {
        (listeners[name] ||= []).push(fn);
      },
    });
    const onConnect: Array<(port: unknown) => void> = [];
    (chromeMock.runtime as unknown as Record<string, unknown>).onConnect = {
      addListener: (fn: (p: unknown) => void) => onConnect.push(fn),
    };
    setupCleanupListeners();
    return { listeners, onConnect };
  };

  it('restores tracked elements on page unload', () => {
    const { listeners } = setupWindow();
    listeners.beforeunload[0]({});
    expect(c.restoreTrackedIfAny).toHaveBeenCalledTimes(1);
  });

  it('restores tracked elements when the extension port disconnects', () => {
    const { onConnect } = setupWindow();
    let disconnect: () => void = () => undefined;
    onConnect[0]({ onDisconnect: { addListener: (fn: () => void) => (disconnect = fn) } });
    disconnect();
    expect(c.restoreTrackedIfAny).toHaveBeenCalledTimes(1);
  });

  it('a trusted Escape asks the background to cancel; untrusted and other keys do not', () => {
    const { listeners } = setupWindow();
    const onKey = listeners.keydown[0];
    onKey({ isTrusted: false, key: 'Escape' });
    onKey({ isTrusted: true, key: 'a' });
    expect(chromeMock.runtime.sendMessage).not.toHaveBeenCalled();
    onKey({ isTrusted: true, key: 'Escape' });
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({
      type: BackgroundMessageType.CancelCapture,
    });
  });

  it('swallows a failed cancel message (extension reloaded)', async () => {
    const { listeners } = setupWindow();
    chromeMock.runtime.sendMessage.mockRejectedValue(new Error('Extension context invalidated'));
    listeners.keydown[0]({ isTrusted: true, key: 'Escape' });
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
  });

  it('exposeUtilities publishes the helpers used by injected scripts, preserving existing keys', () => {
    const win: Record<string, unknown> = { __laqtaContent: { keep: 1 } };
    vi.stubGlobal('window', win);
    exposeUtilities();
    const api = win.__laqtaContent as Record<string, unknown>;
    expect(api.keep).toBe(1);
    for (const name of [
      'scrollToTop',
      'getPageMetrics',
      'scrollDownWithSticky',
      'convertStickyElements',
      'restoreConvertedElements',
      'findMarkedSection',
      'showToast',
      'selectAreaRect',
      'editSelectedRegion',
    ]) {
      expect(typeof api[name], name).toBe('function');
    }
    expect(api.lastHeader).toEqual({ height: 0 });
  });
});
