import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentMessageType } from '@/shared/messageTypes';
import { MAX_CANVAS_SIDE } from '@/shared/canvasLimits';

const h = vi.hoisted(() => ({
  init: vi.fn(),
  append: vi.fn(),
  finalize: vi.fn(),
  cleanup: vi.fn(),
  setDeviceMetrics: vi.fn(),
  sendDebuggerCommand: vi.fn(),
  evalInPage: vi.fn(),
  restoreScrollPosition: vi.fn(),
  sendTab: vi.fn(),
}));

vi.mock('@/background/capture/stitching', () => ({
  initializeScreenshotCombiner: h.init,
  appendScreenshotToCombiner: h.append,
  finalizeScreenshotCombiner: h.finalize,
  cleanupScreenshotCombiner: h.cleanup,
}));
vi.mock('@/background/device', () => ({
  delay: vi.fn(async () => undefined),
  evalInPage: h.evalInPage,
  readScrollPosition: vi.fn(async () => ({ x: 0, y: 321 })),
  restoreScrollPosition: h.restoreScrollPosition,
  sendDebuggerCommand: h.sendDebuggerCommand,
  setDeviceMetrics: h.setDeviceMetrics,
  isSelfDetach: () => false,
}));
vi.mock('@/shared/messaging', () => ({ sendTabMessageWithTimeout: h.sendTab }));

import { performSequentialCapture } from '@/background/sequentialCapture';
import { activeOperations } from '@/background/operations';

const TARGET = { tabId: 5 };

interface PageSpec {
  viewportWidth: number;
  viewportHeight: number;
  totalHeight: number;
  /** Height reported after the viewport emulation is applied (defaults to totalHeight). */
  emulatedHeight?: number;
  /** Max scrollY the page allows (defaults to totalHeight - emulated viewport). */
  maxScrollY?: number;
}

const fakePage = (spec: PageSpec) => {
  let scrollY = 0;
  let emulatedViewport = spec.viewportHeight;
  h.setDeviceMetrics.mockImplementation(async (_t: unknown, m: { height: number }) => {
    emulatedViewport = m.height;
  });
  const scrollRequests: number[] = [];
  h.evalInPage.mockImplementation(async (_t: unknown, expr: string) => {
    const scrollTo = /window\.scrollTo\(0, (-?[\d.]+)\)/.exec(expr);
    if (scrollTo) {
      scrollRequests.push(Number(scrollTo[1]));
      const max = spec.maxScrollY ?? (spec.emulatedHeight ?? spec.totalHeight) - emulatedViewport;
      scrollY = Math.max(0, Math.min(Number(scrollTo[1]), max));
      return undefined;
    }
    if (expr.includes('window.scrollY')) return scrollY;
    if (expr.includes('viewportHeight')) {
      return {
        viewportHeight: spec.viewportHeight,
        viewportWidth: spec.viewportWidth,
        totalHeight: spec.totalHeight,
      };
    }
    return spec.emulatedHeight ?? spec.totalHeight;
  });
  return { scrollRequests };
};

beforeEach(() => {
  Object.values(h).forEach((fn) => fn.mockReset());
  activeOperations.clear();
  h.sendDebuggerCommand.mockImplementation(async (_t: unknown, method: string) =>
    method === 'Page.captureScreenshot' ? { data: 'TILE' } : {}
  );
  h.sendTab.mockResolvedValue({ ok: true, result: [{ id: 'sticky-1' }] });
  h.finalize.mockResolvedValue('COMBINED');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('performSequentialCapture: tiling', () => {
  it('covers the whole page with gap-free, overlapping tiles starting from the top', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000 });
    const result = await performSequentialCapture(TARGET, 5, {});

    expect('warning' in result).toBe(false);
    const r = result as Exclude<typeof result, { warning: unknown } | { preflight: unknown }>;
    expect(r.combinedImage).toBe('COMBINED');
    // tile = 2 x viewport = 1600 CSS px (well under the per-side canvas limit)
    expect(r.viewportHeight).toBe(1600);

    expect(h.init).toHaveBeenCalledTimes(1);
    expect(h.init.mock.calls[0][2]).toMatchObject({
      totalHeight: 3000,
      viewportWidth: 1000,
      viewportHeight: 1600,
    });
    const scrolls = [0, ...h.append.mock.calls.map((c) => c[1].scrollY)];
    expect(scrolls.length).toBe(r.screenshotCount);
    for (let i = 1; i < scrolls.length; i += 1) {
      // no gap: each tile starts before the previous one ends
      expect(scrolls[i]).toBeLessThanOrEqual(scrolls[i - 1] + 1600);
      expect(scrolls[i]).toBeGreaterThanOrEqual(scrolls[i - 1]);
    }
    // the final tile reaches the page bottom, and scrolling is clamped to totalHeight - tile
    expect(Math.max(...scrolls) + 1600).toBeGreaterThanOrEqual(3000);
    expect(Math.max(...scrolls)).toBeLessThanOrEqual(3000 - 1600);
  });

  // Observation, not a correctness bug: totalSteps = ceil(total / step) ignores that the last
  // scroll is clamped to total - tileHeight, so the final tiles can repeat the same scroll
  // offset (a wasted, fully overlapped screenshot per capture).
  it.todo('does not capture a redundant tile at an already-covered scroll offset');

  it('stitches using where the page actually landed, not where it was asked to scroll', async () => {
    // page refuses to scroll beyond 1000 (e.g. content shrank / sticky container)
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000, maxScrollY: 1000 });
    await performSequentialCapture(TARGET, 5, {});
    expect(h.append.mock.calls.map((c) => c[1].scrollY).every((y) => y === 1000)).toBe(true);
  });

  it('re-measures the document height after emulating the viewport (reflow)', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000, emulatedHeight: 1500 });
    const r = (await performSequentialCapture(TARGET, 5, {})) as { totalHeight: number };
    expect(r.totalHeight).toBe(1500);
    expect(h.init.mock.calls[0][2].totalHeight).toBe(1500);
  });

  it('never makes a tile taller than the browser can render in one screenshot', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 12_000, totalHeight: 50_000 });
    const r = (await performSequentialCapture(TARGET, 5, {})) as {
      viewportHeight: number;
      captureScale: number;
    };
    expect(r.viewportHeight * r.captureScale).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
  });

  it('keeps the tile within a short page and never scrolls past the top', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 300 });
    const r = (await performSequentialCapture(TARGET, 5, {})) as { viewportHeight: number };
    expect(r.viewportHeight).toBe(300);
    expect(h.append.mock.calls.every((c) => c[1].scrollY === 0)).toBe(true);
  });

  it('passes the requested image format to the screenshot and the combiner', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 300 });
    await performSequentialCapture(TARGET, 5, { imageFormat: 'webp' } as never);
    const shot = h.sendDebuggerCommand.mock.calls.find((c) => c[1] === 'Page.captureScreenshot')!;
    expect(shot[2]).toMatchObject({ captureBeyondViewport: false, fromSurface: true });
    expect(h.init.mock.calls[0][2].imageFormat).toBe('webp');
    expect(h.finalize).toHaveBeenCalledWith(5, 'webp');
  });
});

describe('performSequentialCapture: size warning', () => {
  it('returns a warning, without capturing anything, when even the minimum scale is too large', async () => {
    // 200000 x 200000 CSS px at the 0.1 floor is 400 MP, above the 220 MP stitch limit
    fakePage({ viewportWidth: 200_000, viewportHeight: 800, totalHeight: 200_000 });
    const result = await performSequentialCapture(TARGET, 5, {});
    expect('warning' in result).toBe(true);
    const warning = (result as { warning: { kind: string; estimatedMegapixels: number } }).warning;
    expect(warning.kind).toBe('full-page-warning');
    expect(warning.estimatedMegapixels).toBeGreaterThan(220);
    expect(h.sendDebuggerCommand.mock.calls.some((c) => c[1] === 'Page.captureScreenshot')).toBe(
      false
    );
    expect(h.setDeviceMetrics).not.toHaveBeenCalled();
    // sticky elements are always restored even on the early return
    expect(h.sendTab).toHaveBeenLastCalledWith(
      5,
      expect.objectContaining({ type: ContentMessageType.RestoreStickyElements }),
      expect.anything()
    );
  });

  it('proceeds when forceProceed is set', async () => {
    fakePage({ viewportWidth: 200_000, viewportHeight: 800, totalHeight: 200_000 });
    const result = await performSequentialCapture(TARGET, 5, { forceProceed: true } as never);
    expect('warning' in result).toBe(false);
  });
});

describe('performSequentialCapture: invalid page metrics', () => {
  it.each([
    ['zero viewport width', { viewportWidth: 0, viewportHeight: 800, totalHeight: 100 }],
    ['NaN height', { viewportWidth: 800, viewportHeight: 800, totalHeight: Number.NaN }],
    ['negative viewport height', { viewportWidth: 800, viewportHeight: -1, totalHeight: 100 }],
  ])('rejects %s with CAPTURE_FAILED and still cleans up', async (_n, spec) => {
    fakePage(spec);
    await expect(performSequentialCapture(TARGET, 5, {})).rejects.toMatchObject({
      code: 'CAPTURE_FAILED',
    });
    expect(h.restoreScrollPosition).toHaveBeenCalledWith(TARGET, { x: 0, y: 321 });
    expect(h.sendTab).toHaveBeenLastCalledWith(
      5,
      expect.objectContaining({ type: ContentMessageType.RestoreStickyElements }),
      expect.anything()
    );
  });
});

describe('performSequentialCapture: sticky elements and cleanup', () => {
  it('hands the converted elements back to the content script for restoration', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 300 });
    await performSequentialCapture(TARGET, 5, {});
    expect(h.sendTab).toHaveBeenNthCalledWith(
      1,
      5,
      { type: ContentMessageType.ConvertStickyElements },
      expect.anything()
    );
    expect(h.sendTab).toHaveBeenNthCalledWith(
      2,
      5,
      { type: ContentMessageType.RestoreStickyElements, convertedElements: [{ id: 'sticky-1' }] },
      expect.anything()
    );
    expect(h.restoreScrollPosition).toHaveBeenCalledWith(TARGET, { x: 0, y: 321 });
  });

  it('still captures when the content script is unavailable, and still sends a restore', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 300 });
    h.sendTab.mockRejectedValue(new Error('Receiving end does not exist'));
    const r = await performSequentialCapture(TARGET, 5, {});
    expect('warning' in r).toBe(false);
    expect(h.sendTab).toHaveBeenCalledTimes(2);
    expect(h.sendTab.mock.calls[1][1].convertedElements).toBeNull();
  });

  it('cleans up the combiner, restores stickies and scroll when a tile fails mid-capture', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000 });
    h.append.mockRejectedValue(new Error('append failed'));
    await expect(performSequentialCapture(TARGET, 5, {})).rejects.toThrow('append failed');
    expect(h.cleanup).toHaveBeenCalledWith(5);
    expect(h.restoreScrollPosition).toHaveBeenCalled();
    expect(h.sendTab.mock.calls.at(-1)![1].type).toBe(ContentMessageType.RestoreStickyElements);
    expect(h.finalize).not.toHaveBeenCalled();
  });

  it('does not clean up a combiner that was already finalized', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 300 });
    await performSequentialCapture(TARGET, 5, {});
    expect(h.cleanup).not.toHaveBeenCalled();
  });

  it('a failing combiner cleanup or sticky restore does not mask the original error', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000 });
    h.append.mockRejectedValue(new Error('original'));
    h.cleanup.mockRejectedValue(new Error('cleanup failed'));
    h.sendTab
      .mockResolvedValueOnce({ ok: true, result: [] })
      .mockRejectedValue(new Error('restore'));
    await expect(performSequentialCapture(TARGET, 5, {})).rejects.toThrow('original');
    expect(h.restoreScrollPosition).toHaveBeenCalled();
  });

  it('stops between tiles when the operation is cancelled', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000 });
    h.init.mockImplementation(async () => {
      activeOperations.set(5, { cancelled: true, type: 'x' });
    });
    await expect(performSequentialCapture(TARGET, 5, {})).rejects.toMatchObject({
      code: 'CAPTURE_CANCELLED',
    });
    expect(h.append).not.toHaveBeenCalled();
    expect(h.cleanup).toHaveBeenCalledWith(5);
  });

  it('reports a debugger disconnect distinctly from a user cancel', async () => {
    fakePage({ viewportWidth: 1000, viewportHeight: 800, totalHeight: 3000 });
    h.init.mockImplementation(async () => {
      activeOperations.set(5, { cancelled: true, type: 'x', cancelReason: 'debugger-detached' });
    });
    await expect(performSequentialCapture(TARGET, 5, {})).rejects.toMatchObject({
      code: 'DEBUGGER_DISCONNECTED',
    });
  });
});
