import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundMessageType } from '@/shared/messageTypes';
import { SETTINGS_MUTATE_MESSAGE, SETTINGS_READ_MESSAGE } from '@/shared/settings/messages';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

const m = vi.hoisted(() => ({
  captureAll: vi.fn(),
  captureCurrentViewport: vi.fn(),
  captureFullPageAll: vi.fn(),
  captureSectionBreakpoints: vi.fn(),
  captureWhateverSequence: vi.fn(),
  captureFullPageNativeAndDownload: vi.fn(),
  incrementScreenshotCount: vi.fn(),
  clearCaptureProgressSession: vi.fn(),
  selectSectionElement: vi.fn(),
  selectElementRect: vi.fn(),
  selectAreaRect: vi.fn(),
  editSelectedRegion: vi.fn(),
  captureRectAt4k: vi.fn(),
  downloadImage: vi.fn(),
  showToastOnPage: vi.fn(),
  withDebuggerSession: vi.fn(),
}));

vi.mock('@/background/flows/breakpoints', () => ({ captureAll: m.captureAll }));
vi.mock('@/background/flows/viewport', () => ({
  captureCurrentViewport: m.captureCurrentViewport,
}));
vi.mock('@/background/flows/fullPageBreakpoints', () => ({
  captureFullPageAll: m.captureFullPageAll,
}));
vi.mock('@/background/flows/section', () => ({
  captureSectionBreakpoints: m.captureSectionBreakpoints,
}));
vi.mock('@/background/flows/fullPage', () => ({
  captureWhateverSequence: m.captureWhateverSequence,
}));
vi.mock('@/background/nativeFullPageCapture', () => ({
  captureFullPageNativeAndDownload: m.captureFullPageNativeAndDownload,
}));
vi.mock('@/background/storage', () => ({ incrementScreenshotCount: m.incrementScreenshotCount }));
vi.mock('@/background/captureProgress', () => ({
  clearCaptureProgressSession: m.clearCaptureProgressSession,
}));
vi.mock('@/background/selection', () => ({
  selectSectionElement: m.selectSectionElement,
  selectElementRect: m.selectElementRect,
  selectAreaRect: m.selectAreaRect,
  editSelectedRegion: m.editSelectedRegion,
}));
vi.mock('@/background/capture/screenshot', () => ({ captureRectAt4k: m.captureRectAt4k }));
vi.mock('@/background/capture/delivery', () => ({ downloadImage: m.downloadImage }));
vi.mock('@/background/capture/pageMetadata', () => ({
  getCapturePageMetadata: vi.fn(async () => ({ filenameTitle: 'Title', filenameHost: 'host' })),
}));
vi.mock('@/background/notifications', () => ({ showToastOnPage: m.showToastOnPage }));
vi.mock('@/background/debuggerSession', () => ({ withDebuggerSession: m.withDebuggerSession }));
vi.mock('@/background/device', () => ({
  delay: vi.fn(async () => undefined),
  isSelfDetach: vi.fn(() => false),
}));

import { registerMessageHandlers } from '@/background/messages';
import { messageHandlers } from '@/background/message-handlers';
import { activeOperations } from '@/background/operations';

let chromeMock: ChromeMock;
const EXT_URL = 'chrome-extension://test-extension-id/';

type Sender = Record<string, unknown>;
const extensionPage: Sender = { id: 'test-extension-id', url: `${EXT_URL}popup.html` };
const contentScript: Sender = {
  id: 'test-extension-id',
  tab: { id: 5 },
  url: 'https://example.com/page',
};
const foreign: Sender = { id: 'other-extension', url: 'chrome-extension://other/x.html' };

/** Sends a message through the registered onMessage listener and resolves with the response. */
const dispatch = async (message: unknown, sender: Sender = extensionPage) => {
  const listener = chromeMock.runtime.onMessage.listeners[0];
  const sendResponse = vi.fn();
  const keepOpen = listener(message, sender, sendResponse);
  await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
  return { keepOpen, response: sendResponse.mock.calls[0][0], sendResponse };
};

beforeEach(() => {
  chromeMock = installChromeMock();
  Object.values(m).forEach((fn) => fn.mockReset());
  m.withDebuggerSession.mockImplementation(
    async (_tab: number, _opts: unknown, run: (s: unknown) => Promise<unknown>) =>
      run({ target: { tabId: 5 }, originalScroll: null })
  );
  m.showToastOnPage.mockResolvedValue(undefined);
  m.incrementScreenshotCount.mockResolvedValue(undefined);
  activeOperations.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  registerMessageHandlers();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('background message registry', () => {
  it('registers exactly one onMessage listener', () => {
    expect(chromeMock.runtime.onMessage.addListener).toHaveBeenCalledTimes(1);
  });

  it('has a handler for every capture/selection/state message type and no stray keys', () => {
    const expected = [
      BackgroundMessageType.CaptureBreakpoints,
      BackgroundMessageType.CaptureFullPageSequential,
      BackgroundMessageType.CaptureFullPageNative,
      BackgroundMessageType.CaptureFullPageBreakpoints,
      BackgroundMessageType.CaptureFullPageBreakpointsStandard,
      BackgroundMessageType.CaptureSectionBreakpoints,
      BackgroundMessageType.CaptureViewport,
      BackgroundMessageType.SelectAndCaptureSection,
      BackgroundMessageType.SelectSection,
      BackgroundMessageType.CaptureElement,
      BackgroundMessageType.CaptureRegion,
      BackgroundMessageType.CancelCapture,
      BackgroundMessageType.GetCapturingState,
    ];
    for (const type of expected) expect(messageHandlers.has(type), type).toBe(true);
    expect(messageHandlers.size).toBe(expected.length);
  });
});

describe('dispatch and sender validation', () => {
  it('keeps the channel open (returns true) for async responses', async () => {
    const { keepOpen } = await dispatch({ type: BackgroundMessageType.GetCapturingState });
    expect(keepOpen).toBe(true);
  });

  it('ignores settings messages and capture progress broadcasts (other listeners own them)', () => {
    const listener = chromeMock.runtime.onMessage.listeners[0];
    const sendResponse = vi.fn();
    expect(listener({ type: SETTINGS_READ_MESSAGE }, extensionPage, sendResponse)).toBe(false);
    expect(listener({ type: SETTINGS_MUTATE_MESSAGE }, extensionPage, sendResponse)).toBe(false);
    expect(
      listener({ type: BackgroundMessageType.CaptureProgress }, extensionPage, sendResponse)
    ).toBe(false);
    expect(sendResponse).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown type', { type: 'definitely-not-a-message' }],
    ['a missing type', {}],
    ['a null message', null],
    ['a string message', 'capture'],
  ])('responds INVALID_MESSAGE for %s', async (_label, message) => {
    const { response } = await dispatch(message);
    expect(response.ok).toBe(false);
    expect(response.error.code).toBe('INVALID_MESSAGE');
  });

  it('rejects a tab-requiring message without a tabId', async () => {
    const { response } = await dispatch({ type: BackgroundMessageType.CaptureViewport });
    expect(response.error.code).toBe('INVALID_MESSAGE');
    expect(m.captureCurrentViewport).not.toHaveBeenCalled();
  });

  it.each([
    BackgroundMessageType.CaptureViewport,
    BackgroundMessageType.CaptureFullPageSequential,
    BackgroundMessageType.CaptureFullPageNative,
    BackgroundMessageType.CaptureFullPageBreakpoints,
    BackgroundMessageType.CaptureBreakpoints,
    BackgroundMessageType.CaptureSectionBreakpoints,
    BackgroundMessageType.SelectSection,
    BackgroundMessageType.SelectAndCaptureSection,
    BackgroundMessageType.CaptureElement,
    BackgroundMessageType.CaptureRegion,
  ])('rejects privileged %s from a content script and from another extension', async (type) => {
    for (const sender of [contentScript, foreign]) {
      const { response } = await dispatch({ type, tabId: 5 }, sender);
      expect(response.ok).toBe(false);
      expect(response.error.code).toBe('INVALID_MESSAGE');
    }
    expect(m.withDebuggerSession).not.toHaveBeenCalled();
    expect(m.captureCurrentViewport).not.toHaveBeenCalled();
    expect(activeOperations.size).toBe(0);
  });

  it('does not treat a content script as an extension page just because it claims an extension URL', async () => {
    // A tab sender whose frame URL is a web page must not pass; one served from the
    // extension origin (e.g. the editor tab) is allowed.
    const spoof = { id: 'test-extension-id', tab: { id: 1 }, url: 'https://evil.example/' };
    const denied = await dispatch({ type: BackgroundMessageType.CaptureViewport, tabId: 1 }, spoof);
    expect(denied.response.error.code).toBe('INVALID_MESSAGE');

    m.captureCurrentViewport.mockResolvedValue({ width: 1 });
    const editorTab = { id: 'test-extension-id', tab: { id: 1 }, url: `${EXT_URL}editor.html` };
    const allowed = await dispatch(
      { type: BackgroundMessageType.CaptureViewport, tabId: 1 },
      editorTab
    );
    expect(allowed.response.ok).toBe(true);
  });
});

describe('capture handlers', () => {
  it('viewport: toasts the failure on the page when notifyOnError is set', async () => {
    m.captureCurrentViewport.mockRejectedValue(new Error('boom'));
    const { response } = await dispatch({
      type: BackgroundMessageType.CaptureViewport,
      tabId: 5,
      options: { notifyOnError: true },
    });
    expect(response.ok).toBe(false);
    expect(m.showToastOnPage).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ variant: 'error' })
    );
  });

  it('viewport: does not toast failures by default', async () => {
    m.captureCurrentViewport.mockRejectedValue(new Error('boom'));
    await dispatch({ type: BackgroundMessageType.CaptureViewport, tabId: 5 });
    expect(m.showToastOnPage).not.toHaveBeenCalled();
  });

  it('viewport: routes to captureCurrentViewport, counts the screenshot and returns the result', async () => {
    m.captureCurrentViewport.mockResolvedValue({ width: 800 });
    const { response } = await dispatch({
      type: BackgroundMessageType.CaptureViewport,
      tabId: 5,
      options: { qualityPreset: 'good' },
    });
    expect(m.captureCurrentViewport).toHaveBeenCalledWith(5, { qualityPreset: 'good' });
    expect(m.incrementScreenshotCount).toHaveBeenCalledTimes(1);
    expect(response).toEqual({ ok: true, result: { width: 800 } });
  });

  it('viewport: defaults options to an empty object', async () => {
    m.captureCurrentViewport.mockResolvedValue({});
    await dispatch({ type: BackgroundMessageType.CaptureViewport, tabId: 5 });
    expect(m.captureCurrentViewport).toHaveBeenCalledWith(5, {});
  });

  it('viewport: failure responds with CAPTURE_FAILED, does not count, and releases the tab lock', async () => {
    m.captureCurrentViewport.mockRejectedValue(new Error('boom'));
    const { response } = await dispatch({ type: BackgroundMessageType.CaptureViewport, tabId: 5 });
    expect(response.ok).toBe(false);
    expect(response.error.code).toBe('CAPTURE_FAILED');
    expect(m.incrementScreenshotCount).not.toHaveBeenCalled();
    expect(activeOperations.has(5)).toBe(false);
  });

  it('holds the per-tab lock while capturing and rejects a second capture on that tab', async () => {
    let finish!: (v: unknown) => void;
    m.captureCurrentViewport.mockImplementation(() => new Promise((r) => (finish = r)));
    const first = dispatch({ type: BackgroundMessageType.CaptureViewport, tabId: 5 });
    await vi.waitFor(() => expect(activeOperations.has(5)).toBe(true));

    const second = await dispatch({ type: BackgroundMessageType.CaptureFullPageNative, tabId: 5 });
    expect(second.response.ok).toBe(false);
    expect(second.response.error.code).toBe('CAPTURE_FAILED');
    expect(m.captureFullPageNativeAndDownload).not.toHaveBeenCalled();

    // other tabs are unaffected
    m.captureFullPageNativeAndDownload.mockResolvedValue({ ok: 1 });
    const otherTab = await dispatch({
      type: BackgroundMessageType.CaptureFullPageNative,
      tabId: 6,
    });
    expect(otherTab.response.ok).toBe(true);

    finish({});
    expect((await first).response.ok).toBe(true);
    expect(activeOperations.has(5)).toBe(false);
  });

  it.each([
    ['sequential', BackgroundMessageType.CaptureFullPageSequential, m.captureWhateverSequence],
    ['native', BackgroundMessageType.CaptureFullPageNative, m.captureFullPageNativeAndDownload],
  ])('full page %s: counts a real capture but not a size warning', async (_n, type, fn) => {
    fn.mockResolvedValueOnce({ screenshotCount: 3 });
    const done = await dispatch({ type, tabId: 5 });
    expect(done.response).toEqual({ ok: true, result: { screenshotCount: 3 } });
    expect(m.incrementScreenshotCount).toHaveBeenCalledTimes(1);

    fn.mockResolvedValueOnce({ warning: { kind: 'full-page-warning' } });
    const warned = await dispatch({ type, tabId: 5 });
    expect(warned.response.ok).toBe(true);
    expect(warned.response.result.warning.kind).toBe('full-page-warning');
    expect(m.incrementScreenshotCount).toHaveBeenCalledTimes(1);
  });

  it('full page breakpoints: omits result when the flow returns nothing', async () => {
    m.captureFullPageAll.mockResolvedValueOnce(undefined);
    expect(
      (await dispatch({ type: BackgroundMessageType.CaptureFullPageBreakpoints, tabId: 5 }))
        .response
    ).toEqual({
      ok: true,
    });
    m.captureFullPageAll.mockResolvedValueOnce({ warning: { kind: 'w' } });
    const warned = await dispatch({
      type: BackgroundMessageType.CaptureFullPageBreakpoints,
      tabId: 5,
    });
    expect(warned.response.result).toEqual({ warning: { kind: 'w' } });
  });

  it('breakpoints and section breakpoints respond ok / CAPTURE_FAILED', async () => {
    m.captureAll.mockResolvedValue(undefined);
    expect(
      (await dispatch({ type: BackgroundMessageType.CaptureBreakpoints, tabId: 5 })).response.ok
    ).toBe(true);
    m.captureSectionBreakpoints.mockRejectedValue(new Error('x'));
    const failed = await dispatch({
      type: BackgroundMessageType.CaptureSectionBreakpoints,
      tabId: 5,
    });
    expect(failed.response.error.code).toBe('CAPTURE_FAILED');
  });

  it('standard breakpoint full page is refused with a warning-level error', async () => {
    const { response } = await dispatch({
      type: BackgroundMessageType.CaptureFullPageBreakpointsStandard,
      tabId: 5,
    });
    expect(response.ok).toBe(false);
    expect(response.error.severity).toBe('warning');
  });
});

describe('selection handlers', () => {
  it('SelectSection returns the selected section', async () => {
    m.selectSectionElement.mockResolvedValue({ sectionId: 's1' });
    const { response } = await dispatch({ type: BackgroundMessageType.SelectSection, tabId: 5 });
    expect(response).toEqual({ ok: true, result: { sectionId: 's1' } });
  });

  it('SelectSection reports a cancelled selection as an error', async () => {
    m.selectSectionElement.mockResolvedValue(null);
    const { response } = await dispatch({ type: BackgroundMessageType.SelectSection, tabId: 5 });
    expect(response.ok).toBe(false);
    expect(response.error.code).toBe('SELECTION_CANCELLED');
  });

  it('SelectAndCaptureSection passes the chosen sectionId to the flow', async () => {
    m.selectSectionElement.mockResolvedValue({ sectionId: 's9' });
    const { response } = await dispatch({
      type: BackgroundMessageType.SelectAndCaptureSection,
      tabId: 5,
      options: { qualityPreset: 'good' },
    });
    expect(m.captureSectionBreakpoints).toHaveBeenCalledWith(5, {
      qualityPreset: 'good',
      sectionId: 's9',
    });
    expect(response.ok).toBe(true);
  });

  it('SelectAndCaptureSection toasts on failure unless notifyOnError is false', async () => {
    m.selectSectionElement.mockResolvedValue(null);
    await dispatch({ type: BackgroundMessageType.SelectAndCaptureSection, tabId: 5 });
    expect(m.showToastOnPage).toHaveBeenCalledTimes(1);
    expect(m.showToastOnPage.mock.calls[0][1].variant).toBe('info');

    m.showToastOnPage.mockClear();
    await dispatch({
      type: BackgroundMessageType.SelectAndCaptureSection,
      tabId: 5,
      options: { notifyOnError: false },
    });
    expect(m.showToastOnPage).not.toHaveBeenCalled();
  });

  describe('CaptureRegion', () => {
    it('captures the edited rect and delivers with the chosen action', async () => {
      m.selectAreaRect.mockResolvedValue({ x: 1, y: 2, width: 3, height: 4 });
      m.editSelectedRegion.mockResolvedValue({
        rect: { x: 10, y: 20, width: 30, height: 40 },
        action: 'copy',
      });
      m.captureRectAt4k.mockResolvedValue({ base64: 'abc', width: 60, height: 80 });
      const { response } = await dispatch({ type: BackgroundMessageType.CaptureRegion, tabId: 5 });
      expect(m.captureRectAt4k).toHaveBeenCalledWith(
        { tabId: 5 },
        { x: 10, y: 20, width: 30, height: 40 },
        {}
      );
      expect(m.downloadImage.mock.calls[0][3]).toMatchObject({
        outputAction: 'copy',
        tabId: 5,
        width: 60,
        height: 80,
      });
      expect(m.incrementScreenshotCount).toHaveBeenCalled();
      expect(response.ok).toBe(true);
      expect(activeOperations.has(5)).toBe(false);
    });

    it('uses a preselected region (padded 30px upward, clamped at 0) without prompting', async () => {
      m.captureRectAt4k.mockResolvedValue({ base64: 'abc', width: 1, height: 1 });
      await dispatch({
        type: BackgroundMessageType.CaptureRegion,
        tabId: 5,
        options: {
          preselectedRegion: { x: 0, y: 10, width: 50, height: 50 },
          autoAction: 'annotate',
        },
      });
      expect(m.selectAreaRect).not.toHaveBeenCalled();
      expect(m.captureRectAt4k.mock.calls[0][1]).toEqual({ x: 0, y: 0, width: 50, height: 80 });
      expect(m.downloadImage.mock.calls[0][3].outputAction).toBe('annotate');
    });

    it('applies the configured filename prefix to region filenames', async () => {
      m.selectAreaRect.mockResolvedValue({ x: 1, y: 2, width: 3, height: 4 });
      m.editSelectedRegion.mockResolvedValue({ rect: { x: 1, y: 1, width: 3, height: 4 } });
      m.captureRectAt4k.mockResolvedValue({ base64: 'abc', width: 6, height: 8 });
      await dispatch({
        type: BackgroundMessageType.CaptureRegion,
        tabId: 5,
        options: { prefix: 'acme' },
      });
      expect(m.downloadImage.mock.calls[0][1]).toMatch(/^acme_/);
    });

    it('cancelled selection responds SELECTION_CANCELLED, never captures, and releases the lock', async () => {
      m.selectAreaRect.mockResolvedValue(null);
      const { response } = await dispatch({ type: BackgroundMessageType.CaptureRegion, tabId: 5 });
      expect(response.error.code).toBe('SELECTION_CANCELLED');
      expect(m.captureRectAt4k).not.toHaveBeenCalled();
      expect(activeOperations.has(5)).toBe(false);
    });

    it('a capture failure toasts, responds with the error and releases the lock', async () => {
      m.selectAreaRect.mockResolvedValue({ x: 0, y: 0, width: 1, height: 1 });
      m.editSelectedRegion.mockResolvedValue({ rect: { x: 0, y: 0, width: 1, height: 1 } });
      m.captureRectAt4k.mockRejectedValue(new Error('gpu'));
      const { response } = await dispatch({ type: BackgroundMessageType.CaptureRegion, tabId: 5 });
      expect(response.error.code).toBe('CAPTURE_FAILED');
      expect(m.showToastOnPage).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ variant: 'error' })
      );
      expect(activeOperations.has(5)).toBe(false);
    });
  });

  describe('CaptureElement', () => {
    const setup = (action: string) => {
      m.selectElementRect.mockResolvedValue({ x: 0, y: 0, width: 5, height: 5 });
      m.editSelectedRegion.mockResolvedValue({ rect: { x: 1, y: 1, width: 5, height: 5 }, action });
      m.captureRectAt4k.mockResolvedValue({ base64: 'abc', width: 5, height: 5 });
    };

    it('downgrades annotate to download when annotating from selection is disabled', async () => {
      setup('annotate');
      await dispatch({
        type: BackgroundMessageType.CaptureElement,
        tabId: 5,
        options: { allowEditInSelection: false },
      });
      expect(m.editSelectedRegion.mock.calls[0][2]).toEqual({ allowEdit: false });
      expect(m.downloadImage.mock.calls[0][3].outputAction).toBe('download');
    });

    it('keeps annotate by default', async () => {
      setup('annotate');
      await dispatch({ type: BackgroundMessageType.CaptureElement, tabId: 5 });
      expect(m.downloadImage.mock.calls[0][3].outputAction).toBe('annotate');
    });

    it('applies the configured filename prefix and format to element filenames', async () => {
      setup('download');
      await dispatch({
        type: BackgroundMessageType.CaptureElement,
        tabId: 5,
        options: { prefix: 'acme', imageFormat: 'png' },
      });
      expect(m.downloadImage.mock.calls[0][1]).toMatch(/^acme_.+\.png$/);
    });

    it('cancelled element selection is an info-level error', async () => {
      m.selectElementRect.mockResolvedValue(null);
      const { response } = await dispatch({ type: BackgroundMessageType.CaptureElement, tabId: 5 });
      expect(response.error.code).toBe('SELECTION_CANCELLED');
      expect(m.showToastOnPage.mock.calls[0][1].variant).toBe('info');
    });
  });
});

describe('state handlers', () => {
  it('GetCapturingState reflects active operations', async () => {
    expect((await dispatch({ type: BackgroundMessageType.GetCapturingState })).response).toEqual({
      isCapturing: false,
    });
    activeOperations.set(9, { cancelled: false, type: 'x' });
    expect((await dispatch({ type: BackgroundMessageType.GetCapturingState })).response).toEqual({
      isCapturing: true,
    });
  });

  it('CancelCapture from an extension page cancels the named tab and clears progress', async () => {
    const op = { cancelled: false, type: 'x' };
    activeOperations.set(7, op);
    const { response } = await dispatch({ type: BackgroundMessageType.CancelCapture, tabId: 7 });
    expect(op.cancelled).toBe(true);
    expect(m.clearCaptureProgressSession).toHaveBeenCalled();
    expect(response).toEqual({ ok: true, cancelled: true });
  });

  it('CancelCapture from a content script can only cancel its own tab', async () => {
    const own = { cancelled: false, type: 'x' };
    const other = { cancelled: false, type: 'y' };
    activeOperations.set(5, own);
    activeOperations.set(7, other);
    const { response } = await dispatch(
      { type: BackgroundMessageType.CancelCapture, tabId: 7 },
      contentScript
    );
    expect(other.cancelled).toBe(false);
    expect(own.cancelled).toBe(true);
    expect(response.cancelled).toBe(true);
  });

  it('CancelCapture with nothing running reports no_active_operation', async () => {
    const { response } = await dispatch({ type: BackgroundMessageType.CancelCapture, tabId: 7 });
    expect(response).toEqual({ ok: true, cancelled: false, reason: 'no_active_operation' });
    expect(m.clearCaptureProgressSession).not.toHaveBeenCalled();
  });
});

describe('response behavior', () => {
  it('responds only once even if a handler both responds and then throws', async () => {
    const entry = messageHandlers.get(BackgroundMessageType.GetCapturingState)!;
    const original = entry.handle;
    entry.handle = async ({ respondOk }) => {
      respondOk();
      throw new Error('late failure');
    };
    try {
      const { sendResponse } = await dispatch({ type: BackgroundMessageType.GetCapturingState });
      await new Promise((r) => setTimeout(r, 5));
      expect(sendResponse).toHaveBeenCalledTimes(1);
      expect(sendResponse.mock.calls[0][0].ok).toBe(true);
    } finally {
      entry.handle = original;
    }
  });

  it('turns an unexpected handler throw into a structured error response', async () => {
    const entry = messageHandlers.get(BackgroundMessageType.GetCapturingState)!;
    const original = entry.handle;
    entry.handle = async () => {
      throw new Error('unexpected');
    };
    try {
      const { response } = await dispatch({ type: BackgroundMessageType.GetCapturingState });
      expect(response.ok).toBe(false);
      expect(response.error.userMessage).toBeTruthy();
    } finally {
      entry.handle = original;
    }
  });
});
