// Capture flows run through the real withDebuggerSession; only the browser-facing
// collaborators are mocked, so attach/detach pairing is verified at flow level.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentMessageType } from '@/shared/messageTypes';

const h = vi.hoisted(() => ({
  events: [] as string[],
  attach: vi.fn(),
  detach: vi.fn(),
  sendDebuggerCommand: vi.fn(),
  setDeviceMetrics: vi.fn(),
  getViewport: vi.fn(),
  downloadImage: vi.fn(),
  showToast: vi.fn(),
  increment: vi.fn(),
  sendTab: vi.fn(),
  sequential: vi.fn(),
  captureHQ: vi.fn(),
}));

vi.mock('@/background/device', () => ({
  attachDebugger: h.attach,
  detachDebugger: h.detach,
  ensurePageDomain: vi.fn(async () => undefined),
  readScrollPosition: vi.fn(async () => ({ x: 0, y: 0 })),
  restoreScrollPosition: vi.fn(async () => undefined),
  resetDeviceMetrics: vi.fn(async () => {
    h.events.push('reset');
  }),
  sendDebuggerCommand: h.sendDebuggerCommand,
  setDeviceMetrics: h.setDeviceMetrics,
  getCurrentViewportMetrics: h.getViewport,
  delay: vi.fn(async () => undefined),
  isSelfDetach: () => false,
}));
vi.mock('@/background/capture/delivery', () => ({ downloadImage: h.downloadImage }));
vi.mock('@/background/capture/pageMetadata', () => ({
  getCapturePageMetadata: vi.fn(async () => ({
    filenameTitle: 'Example',
    pageTitle: 'Example',
    domain: 'example.com',
  })),
}));
vi.mock('@/background/notifications', () => ({ showToastOnPage: h.showToast }));
vi.mock('@/background/storage', () => ({ incrementScreenshotCount: h.increment }));
vi.mock('@/shared/messaging', () => ({ sendTabMessageWithTimeout: h.sendTab }));
vi.mock('@/background/sequentialCapture', () => ({ performSequentialCapture: h.sequential }));
vi.mock('@/background/capture/screenshot', () => ({
  captureScreenshotHighQuality: h.captureHQ,
}));

import { captureCurrentViewport } from '@/background/flows/viewport';
import { captureSectionBreakpoints } from '@/background/flows/section';
import { captureWhateverSequence } from '@/background/flows/fullPage';
import { captureFullPageAll } from '@/background/flows/fullPageBreakpoints';
import { captureAll } from '@/background/flows/breakpoints';
import { activeOperations } from '@/background/operations';

beforeEach(() => {
  Object.values(h).forEach((fn) => {
    if (typeof fn === 'function' && 'mockReset' in fn) fn.mockReset();
  });
  h.events.length = 0;
  activeOperations.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  h.attach.mockImplementation(async (tabId: number) => ({ tabId }));
  h.detach.mockImplementation(async () => {
    h.events.push('detach');
  });
  h.sendDebuggerCommand.mockResolvedValue({ data: 'IMG' });
  h.setDeviceMetrics.mockResolvedValue(undefined);
  h.showToast.mockResolvedValue(undefined);
  h.downloadImage.mockResolvedValue(undefined);
  h.increment.mockResolvedValue(undefined);
  h.sendTab.mockResolvedValue({ ok: true });
  h.captureHQ.mockResolvedValue('IMG');
});

const expectCleanDetach = () => {
  expect(h.detach).toHaveBeenCalledTimes(1);
  expect(h.events.at(-1)).toBe('detach');
};

describe('captureCurrentViewport', () => {
  const metrics = {
    width: 1280,
    height: 720,
    devicePixelRatio: 2,
    scrollX: 10,
    scrollY: 40,
    documentWidth: 1280,
    documentHeight: 5000,
  };

  it('clips at the current scroll position, delivers once, and detaches', async () => {
    h.getViewport.mockResolvedValue(metrics);
    const result = await captureCurrentViewport(3, { outputAction: 'copy' });

    const shot = h.sendDebuggerCommand.mock.calls.find((c) => c[1] === 'Page.captureScreenshot')!;
    expect(shot[2].clip).toMatchObject({ x: 10, y: 40 });
    expect(shot[2].captureBeyondViewport).toBe(true);
    expect(h.downloadImage).toHaveBeenCalledTimes(1);
    expect(h.downloadImage.mock.calls[0][3]).toMatchObject({ outputAction: 'copy', tabId: 3 });
    expect(h.showToast.mock.calls[0][1].message).toContain('copied');
    expect(result).toMatchObject({ width: 1280, height: 720, scrollX: 10, scrollY: 40 });
    expectCleanDetach();
  });

  it('fails with CAPTURE_FAILED when viewport metrics are unavailable, still detaching and resetting', async () => {
    h.getViewport.mockResolvedValue(null);
    await expect(captureCurrentViewport(3)).rejects.toMatchObject({ code: 'CAPTURE_FAILED' });
    expect(h.downloadImage).not.toHaveBeenCalled();
    expect(h.events).toEqual(['reset', 'detach']);
  });

  it('propagates a screenshot failure without delivering anything, and detaches', async () => {
    h.getViewport.mockResolvedValue(metrics);
    h.sendDebuggerCommand.mockImplementation(async (_t: unknown, method: string) => {
      if (method === 'Page.captureScreenshot') throw new Error('capture blew up');
      return {};
    });
    await expect(captureCurrentViewport(3)).rejects.toThrow('capture blew up');
    expect(h.downloadImage).not.toHaveBeenCalled();
    expectCleanDetach();
  });

  it('does not attach-leak when delivery fails', async () => {
    h.getViewport.mockResolvedValue(metrics);
    h.downloadImage.mockRejectedValue(new Error('download failed'));
    await expect(captureCurrentViewport(3)).rejects.toThrow('download failed');
    expect(h.showToast).not.toHaveBeenCalled();
    expectCleanDetach();
  });

  it('does not detach when attaching fails', async () => {
    h.attach.mockRejectedValue(new Error('already attached'));
    await expect(captureCurrentViewport(3)).rejects.toThrow('already attached');
    expect(h.detach).not.toHaveBeenCalled();
  });
});

describe('captureWhateverSequence (full page)', () => {
  const sequentialResult = {
    combinedImage: 'COMBINED',
    screenshotCount: 3,
    totalHeight: 3000,
    viewportHeight: 1600,
    viewportWidth: 1000,
    captureScale: 2,
    preferredCaptureScale: 2,
    outputWidth: 2000,
    outputHeight: 6000,
    totalSteps: 3,
  };

  it('delivers the stitched image with the output action and reports the result', async () => {
    h.sequential.mockResolvedValue(sequentialResult);
    const result = await captureWhateverSequence(4, { outputAction: 'annotate' });
    expect(h.downloadImage.mock.calls[0][0]).toBe('COMBINED');
    expect(h.downloadImage.mock.calls[0][3]).toMatchObject({
      outputAction: 'annotate',
      height: 3000,
      captureScale: 2,
    });
    expect(result).toMatchObject({ combined: true, screenshotCount: 3, outputHeight: 6000 });
    expectCleanDetach();
  });

  it('passes a size warning straight through without downloading, and detaches', async () => {
    h.sequential.mockResolvedValue({ warning: { kind: 'full-page-warning' } });
    const result = await captureWhateverSequence(4);
    expect(result).toEqual({ warning: { kind: 'full-page-warning' } });
    expect(h.downloadImage).not.toHaveBeenCalled();
    expectCleanDetach();
  });

  it('detaches when stitching throws', async () => {
    h.sequential.mockRejectedValue(new Error('stitch failed'));
    await expect(captureWhateverSequence(4)).rejects.toThrow('stitch failed');
    expectCleanDetach();
  });
});

describe('captureFullPageAll (full page at each breakpoint)', () => {
  const seq = { combinedImage: 'C', captureScale: 1 };

  it('captures each breakpoint with floored sizes, suffixes the filename and counts each', async () => {
    h.sequential.mockResolvedValue(seq);
    const result = await captureFullPageAll(4, {
      breakpoints: [
        { width: 375.9, height: 667.2 },
        { width: 1440, height: 900 },
      ],
      imageFormat: 'png',
    } as never);
    expect(result).toBeUndefined();
    expect(h.setDeviceMetrics.mock.calls.map((c) => c[1])).toEqual([
      { width: 375, height: 667, scale: 1, mobile: false },
      { width: 1440, height: 900, scale: 1, mobile: false },
    ]);
    const names = h.downloadImage.mock.calls.map((c) => c[1]);
    expect(names[0]).toMatch(/_375x667\.\w+$/);
    expect(names[1]).toMatch(/_1440x900\.\w+$/);
    expect(h.increment).toHaveBeenCalledTimes(2);
    expect(h.showToast.mock.calls[0][1].message).toContain('2 breakpoints');
    expectCleanDetach();
  });

  it('adds the breakpoint size to the filename for JPEG output too', async () => {
    h.sequential.mockResolvedValue(seq);
    await captureFullPageAll(4, {
      breakpoints: [{ width: 375, height: 667 }],
      imageFormat: 'jpeg',
    } as never);
    expect(h.downloadImage.mock.calls[0][1]).toMatch(/_375x667\.jpg$/);
  });

  it('stops at the first size warning and tags it with the breakpoint', async () => {
    h.sequential.mockResolvedValueOnce(seq).mockResolvedValueOnce({
      warning: { kind: 'full-page-warning' },
    });
    const result = await captureFullPageAll(4, {
      breakpoints: [
        { width: 400, height: 800 },
        { width: 800, height: 600 },
        { width: 1200, height: 600 },
      ],
    } as never);
    expect(result).toMatchObject({
      warning: { kind: 'full-page-warning', breakpoint: { width: 800, height: 600 } },
    });
    expect(h.sequential).toHaveBeenCalledTimes(2);
    expect(h.downloadImage).toHaveBeenCalledTimes(1);
    expectCleanDetach();
  });

  it('clamps nonsensical breakpoint sizes to at least 1px', async () => {
    h.sequential.mockResolvedValue(seq);
    await captureFullPageAll(4, { breakpoints: [{ width: 0, height: -5 }] } as never);
    expect(h.setDeviceMetrics.mock.calls[0][1]).toMatchObject({ width: 1, height: 1 });
  });

  it('with no breakpoints captures nothing and shows no toast', async () => {
    await captureFullPageAll(4, {});
    expect(h.sequential).not.toHaveBeenCalled();
    expect(h.showToast).not.toHaveBeenCalled();
    expectCleanDetach();
  });

  it('honours cancellation before the next breakpoint and detaches', async () => {
    h.sequential.mockImplementation(async () => {
      activeOperations.set(4, { cancelled: true, type: 'x' });
      return seq;
    });
    await expect(
      captureFullPageAll(4, {
        breakpoints: [
          { width: 400, height: 800 },
          { width: 800, height: 600 },
        ],
      } as never)
    ).rejects.toMatchObject({ code: 'CAPTURE_CANCELLED' });
    expect(h.sequential).toHaveBeenCalledTimes(1);
    expectCleanDetach();
  });
});

describe('captureAll (viewport breakpoints)', () => {
  it('captures every breakpoint, then toasts once', async () => {
    h.sendTab.mockResolvedValue({ ok: true, elements: { elements: [] } });
    await captureAll(4, {
      breakpoints: [
        { width: 375, height: 667 },
        { width: 768, height: 1024 },
      ],
    } as never);
    expect(h.captureHQ).toHaveBeenCalledTimes(2);
    expect(h.increment).toHaveBeenCalledTimes(2);
    expect(h.showToast).toHaveBeenCalledTimes(1);
    expectCleanDetach();
  });

  it('continues when visible-element tracking is unavailable', async () => {
    h.sendTab.mockRejectedValue(new Error('no content script'));
    await captureAll(4, { breakpoints: [{ width: 375, height: 667 }] } as never);
    expect(h.captureHQ).toHaveBeenCalledTimes(1);
  });

  it('scrolls to the tracked element when one is visible', async () => {
    h.sendTab.mockResolvedValue({ ok: true, elements: { elements: [{ id: 1 }] } });
    await captureAll(4, { breakpoints: [{ width: 375, height: 667 }] } as never);
    expect(
      h.sendTab.mock.calls.some((c) => c[1].type === ContentMessageType.ScrollToFirstVisible)
    ).toBe(true);
  });

  it('a failed screenshot aborts the run, skips the toast, and detaches', async () => {
    h.sendTab.mockResolvedValue({ ok: true });
    h.captureHQ.mockResolvedValueOnce('IMG').mockRejectedValueOnce(new Error('tab crashed'));
    await expect(
      captureAll(4, {
        breakpoints: [
          { width: 375, height: 667 },
          { width: 768, height: 1024 },
        ],
      } as never)
    ).rejects.toThrow('tab crashed');
    expect(h.increment).toHaveBeenCalledTimes(1);
    expect(h.showToast).not.toHaveBeenCalled();
    expectCleanDetach();
  });
});

describe('captureSectionBreakpoints', () => {
  const route = (section: unknown) =>
    h.sendTab.mockImplementation(async (_t: number, msg: { type: string }) =>
      msg.type === ContentMessageType.FindMarkedSection ? { result: section } : { ok: true }
    );
  const clearCalls = () =>
    h.sendTab.mock.calls.filter((c) => c[1].type === ContentMessageType.ClearSectionMarker);

  it('clips the section including the fixed header offset and clears the marker', async () => {
    route({
      found: true,
      rect: { x: 0, y: 500, width: 800, height: 300 },
      fixedHeader: { height: 60 },
    });
    const result = await captureSectionBreakpoints(4, {
      breakpoints: [{ width: 800, height: 600 }],
    } as never);
    const shot = h.sendDebuggerCommand.mock.calls.find((c) => c[1] === 'Page.captureScreenshot')!;
    expect(shot[2].clip).toMatchObject({ x: 0, y: 440, width: 800, height: 360 });
    expect(result).toEqual({ capturedCount: 1 });
    expect(clearCalls()).toHaveLength(1);
    expectCleanDetach();
  });

  it('never clips above the page top', async () => {
    route({
      found: true,
      rect: { x: 0, y: 10, width: 800, height: 300 },
      fixedHeader: { height: 60 },
    });
    await captureSectionBreakpoints(4, { breakpoints: [{ width: 800, height: 600 }] } as never);
    const shot = h.sendDebuggerCommand.mock.calls.find((c) => c[1] === 'Page.captureScreenshot')!;
    expect(shot[2].clip.y).toBe(0);
  });

  it('skips a breakpoint where the section is not found', async () => {
    route({ found: false });
    const result = await captureSectionBreakpoints(4, {
      breakpoints: [{ width: 800, height: 600 }],
    } as never);
    expect(result).toEqual({ capturedCount: 0 });
    expect(h.downloadImage).not.toHaveBeenCalled();
    expect(h.showToast).not.toHaveBeenCalled();
    expect(clearCalls()).toHaveLength(1);
  });

  it('clears the marker and detaches even when the capture fails', async () => {
    route({ found: true, rect: { x: 0, y: 0, width: 10, height: 10 } });
    h.sendDebuggerCommand.mockRejectedValue(new Error('shot failed'));
    await expect(
      captureSectionBreakpoints(4, { breakpoints: [{ width: 800, height: 600 }] } as never)
    ).rejects.toThrow('shot failed');
    expect(clearCalls()).toHaveLength(1);
    expectCleanDetach();
  });

  it('survives a failing marker cleanup', async () => {
    h.sendTab.mockImplementation(async (_t: number, msg: { type: string }) => {
      if (msg.type === ContentMessageType.ClearSectionMarker) throw new Error('gone');
      if (msg.type === ContentMessageType.FindMarkedSection) return { result: { found: false } };
      return { ok: true };
    });
    await expect(
      captureSectionBreakpoints(4, { breakpoints: [{ width: 800, height: 600 }] } as never)
    ).resolves.toEqual({ capturedCount: 0 });
    expectCleanDetach();
  });
});
