import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentMessageType } from '@/shared/messageTypes';
import { MAX_NATIVE_STITCH_HEIGHT } from '@/shared/canvasLimits';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

const n = vi.hoisted(() => ({
  init: vi.fn(),
  append: vi.fn(),
  finalize: vi.fn(),
  cleanup: vi.fn(),
  downloadImage: vi.fn(),
  showToast: vi.fn(),
  captureTab: vi.fn(),
  sendTab: vi.fn(),
}));

vi.mock('@/background/capture/stitching', () => ({
  initializeScreenshotCombiner: n.init,
  appendScreenshotToCombiner: n.append,
  finalizeScreenshotCombiner: n.finalize,
  cleanupScreenshotCombiner: n.cleanup,
}));
vi.mock('@/background/capture/delivery', () => ({ downloadImage: n.downloadImage }));
vi.mock('@/background/capture/pageMetadata', () => ({
  getCapturePageMetadata: vi.fn(async () => ({ filenameTitle: 'Doc', pageTitle: 'Doc' })),
}));
vi.mock('@/background/capture/visibleTab', () => ({
  captureVisibleTabImage: n.captureTab,
  getWindowId: vi.fn(async () => 9),
}));
vi.mock('@/background/notifications', () => ({ showToastOnPage: n.showToast }));
vi.mock('@/shared/messaging', () => ({ sendTabMessageWithTimeout: n.sendTab }));
vi.mock('@/background/device', () => ({
  delay: vi.fn(async () => undefined),
  isSelfDetach: () => false,
}));

import { captureFullPageNativeAndDownload } from '@/background/nativeFullPageCapture';
import { activeOperations } from '@/background/operations';

type Extra = {
  scripting: { insertCSS: ReturnType<typeof vi.fn>; removeCSS: ReturnType<typeof vi.fn> };
};
let chromeMock: ChromeMock & Extra;

interface Page {
  innerWidth: number;
  innerHeight: number;
  clientWidth: number;
  clientHeight: number;
  totalHeight: number;
  dpr: number;
  startScrollY: number;
}
const defaultPage: Page = {
  innerWidth: 1280,
  innerHeight: 1000,
  clientWidth: 1280,
  clientHeight: 1000,
  totalHeight: 3000,
  dpr: 2,
  startScrollY: 750,
};
let scrollLog: Array<{ x: number; y: number }>;

const installPage = (overrides: Partial<Page> = {}) => {
  const page = { ...defaultPage, ...overrides };
  let scrollX = 0;
  let scrollY = page.startScrollY;
  scrollLog = [];
  chromeMock.scripting.executeScript.mockImplementation(
    async ({ func, args }: { func: (...a: number[]) => unknown; args?: number[] }) => {
      if (args) {
        const [x, y] = args;
        scrollLog.push({ x, y });
        scrollX = x;
        scrollY = Math.max(0, Math.min(y, page.totalHeight - page.innerHeight));
        return [{ result: undefined }];
      }
      void func;
      return [
        {
          result: {
            viewportHeight: page.innerHeight,
            viewportWidth: page.innerWidth,
            clientWidth: page.clientWidth,
            clientHeight: page.clientHeight,
            totalHeight: page.totalHeight,
            scrollX,
            scrollY,
            devicePixelRatio: page.dpr,
          },
        },
      ];
    }
  );
};

beforeEach(() => {
  chromeMock = installChromeMock() as ChromeMock & Extra;
  chromeMock.scripting.insertCSS = vi.fn(async () => undefined);
  chromeMock.scripting.removeCSS = vi.fn(async () => undefined);
  Object.values(n).forEach((fn) => fn.mockReset());
  activeOperations.clear();
  n.captureTab.mockResolvedValue('TILE');
  n.finalize.mockResolvedValue('COMBINED');
  n.sendTab.mockResolvedValue({ ok: true, result: [{ id: 'sticky' }] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  installPage();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const stickyMessages = () => n.sendTab.mock.calls.map((c) => c[1]);

describe('captureFullPageNativeAndDownload', () => {
  it('scrolls tile by tile, stitches in order, and downloads the combined image', async () => {
    const result = await captureFullPageNativeAndDownload(5, {});
    expect('warning' in result).toBe(false);
    expect(result).toMatchObject({
      screenshotCount: 4,
      totalHeight: 3000,
      viewportHeight: 1000,
      viewportWidth: 1280,
      combined: true,
      method: 'native',
    });
    expect(n.init).toHaveBeenCalledTimes(1);
    expect(n.init.mock.calls[0][2]).toMatchObject({ totalHeight: 3000, viewportHeight: 1000 });
    // 90% step, last scroll clamped to totalHeight - viewport
    expect(n.append.mock.calls.map((c) => c[1].scrollY)).toEqual([900, 1800, 2000]);
    expect(n.downloadImage).toHaveBeenCalledWith(
      'COMBINED',
      expect.any(String),
      expect.any(String),
      expect.objectContaining({
        outputAction: 'download',
        width: 1280,
        height: 3000,
        captureScale: 2,
      })
    );
    expect(n.showToast).toHaveBeenCalledTimes(1);
  });

  it('captures a short page with exactly one tile', async () => {
    installPage({ totalHeight: 600, innerHeight: 1000, clientHeight: 1000 });
    const result = await captureFullPageNativeAndDownload(5, {});
    expect((result as { screenshotCount: number }).screenshotCount).toBe(1);
    expect(n.append).not.toHaveBeenCalled();
  });

  it('hides scrollbars for the capture and removes the style afterwards', async () => {
    await captureFullPageNativeAndDownload(5, {});
    const css = chromeMock.scripting.insertCSS.mock.calls[0][0].css;
    expect(css).toContain('scrollbar-width: none');
    expect(chromeMock.scripting.removeCSS).toHaveBeenCalledTimes(1);
    expect(chromeMock.scripting.removeCSS.mock.calls[0][0].css).toBe(css);
  });

  it('restores the user scroll position last, after the style is removed (including a position of 0)', async () => {
    const order: string[] = [];
    chromeMock.scripting.removeCSS.mockImplementation(async () => {
      order.push('removeCSS');
    });
    await captureFullPageNativeAndDownload(5, {});
    expect(scrollLog.at(-1)).toEqual({ x: 0, y: 750 });

    installPage({ startScrollY: 0 });
    await captureFullPageNativeAndDownload(5, {});
    expect(scrollLog.at(-1)).toEqual({ x: 0, y: 0 });
    expect(scrollLog.length).toBeGreaterThan(1);
    expect(order).toEqual(['removeCSS', 'removeCSS']);
  });

  it('restores sticky elements with the list the content script returned', async () => {
    await captureFullPageNativeAndDownload(5, {});
    const messages = stickyMessages();
    expect(messages[0]).toEqual({ type: ContentMessageType.ConvertStickyElements });
    expect(messages.at(-1)).toEqual({
      type: ContentMessageType.RestoreStickyElements,
      convertedElements: [{ id: 'sticky' }],
    });
  });

  it('continues without sticky conversion when the content script is missing, yet still sends a restore', async () => {
    n.sendTab.mockRejectedValue(new Error('Receiving end does not exist'));
    const result = await captureFullPageNativeAndDownload(5, {});
    expect('warning' in result).toBe(false);
    expect(stickyMessages().at(-1)).toMatchObject({
      type: ContentMessageType.RestoreStickyElements,
      convertedElements: null,
    });
  });

  it('still removes the CSS if inserting it reported a failure (it may have applied)', async () => {
    chromeMock.scripting.insertCSS.mockRejectedValue(new Error('Cannot access'));
    const result = await captureFullPageNativeAndDownload(5, {});
    expect('warning' in result).toBe(false);
    expect(chromeMock.scripting.removeCSS).toHaveBeenCalledTimes(1);
  });

  it('a failing CSS removal does not stop scroll and sticky restoration', async () => {
    chromeMock.scripting.removeCSS.mockRejectedValue(new Error('tab closed'));
    await captureFullPageNativeAndDownload(5, {});
    expect(scrollLog.at(-1)).toEqual({ x: 0, y: 750 });
    expect(stickyMessages().at(-1)).toMatchObject({
      type: ContentMessageType.RestoreStickyElements,
    });
  });

  describe('size warning', () => {
    it('warns for pages taller than the native limit without capturing, and still cleans up', async () => {
      installPage({ totalHeight: MAX_NATIVE_STITCH_HEIGHT + 1 });
      const result = await captureFullPageNativeAndDownload(5, {});
      expect(result).toMatchObject({ warning: { kind: 'full-page-warning' } });
      expect(n.captureTab).not.toHaveBeenCalled();
      expect(chromeMock.scripting.removeCSS).toHaveBeenCalled();
      expect(scrollLog.at(-1)).toEqual({ x: 0, y: 750 });
      expect(stickyMessages().at(-1)).toMatchObject({
        type: ContentMessageType.RestoreStickyElements,
      });
    });

    it('warns when the pixel count (height x DPR) is too large even for a shorter page', async () => {
      installPage({ totalHeight: 25_000, innerWidth: 3000, clientWidth: 3000, dpr: 3 });
      const result = await captureFullPageNativeAndDownload(5, {});
      expect('warning' in result).toBe(true);
    });

    it('proceeds past the limit when forceProceed is set', async () => {
      installPage({ totalHeight: MAX_NATIVE_STITCH_HEIGHT + 1 });
      const result = await captureFullPageNativeAndDownload(5, { forceProceed: true });
      expect('warning' in result).toBe(false);
    });

    it('a preflight stops after the size check: a warning, or clear without capturing', async () => {
      installPage({ totalHeight: MAX_NATIVE_STITCH_HEIGHT + 1 });
      expect(await captureFullPageNativeAndDownload(5, { preflightOnly: true })).toMatchObject({
        warning: { kind: 'full-page-warning' },
      });

      installPage();
      expect(await captureFullPageNativeAndDownload(5, { preflightOnly: true })).toEqual({
        preflight: 'clear',
      });
      expect(n.captureTab).not.toHaveBeenCalled();
      expect(n.downloadImage).not.toHaveBeenCalled();
      expect(chromeMock.scripting.removeCSS).toHaveBeenCalled();
      expect(scrollLog.at(-1)).toEqual({ x: 0, y: 750 });
    });
  });

  describe('scrollbar gutter crop', () => {
    it('crops tiles when a scrollbar gutter survives the hide style', async () => {
      installPage({ clientWidth: 1265 });
      vi.stubGlobal(
        'createImageBitmap',
        vi.fn(async () => ({ width: 2560, height: 2000, close: vi.fn() }))
      );
      await captureFullPageNativeAndDownload(5, {});
      const options = n.init.mock.calls[0][2];
      expect(options.viewportWidth).toBe(1265);
      expect(options.crop).toBeTruthy();
      expect(options.crop.width).toBeLessThan(2560);
    });

    it('does not crop when there is no gutter', async () => {
      await captureFullPageNativeAndDownload(5, {});
      expect(n.init.mock.calls[0][2].crop).toBeUndefined();
    });

    it('captures uncropped, rather than failing, if the tile cannot be measured', async () => {
      installPage({ clientWidth: 1265 });
      vi.stubGlobal(
        'createImageBitmap',
        vi.fn(async () => {
          throw new Error('decode failed');
        })
      );
      await captureFullPageNativeAndDownload(5, {});
      expect(n.init.mock.calls[0][2].crop).toBeUndefined();
    });
  });

  describe('failure and cancellation cleanup', () => {
    it('cleans up the combiner, CSS, scroll and stickies when a tile fails', async () => {
      n.append.mockRejectedValue(new Error('append failed'));
      await expect(captureFullPageNativeAndDownload(5, {})).rejects.toThrow('append failed');
      expect(n.cleanup).toHaveBeenCalledWith(5);
      expect(chromeMock.scripting.removeCSS).toHaveBeenCalled();
      expect(scrollLog.at(-1)).toEqual({ x: 0, y: 750 });
      expect(stickyMessages().at(-1)).toMatchObject({
        type: ContentMessageType.RestoreStickyElements,
      });
      expect(n.downloadImage).not.toHaveBeenCalled();
    });

    it('stops when cancelled mid-capture, without downloading', async () => {
      n.captureTab.mockImplementationOnce(async () => 'TILE');
      n.init.mockImplementation(async () => {
        activeOperations.set(5, { cancelled: true, type: 'x' });
      });
      await expect(captureFullPageNativeAndDownload(5, {})).rejects.toMatchObject({
        code: 'CAPTURE_CANCELLED',
      });
      expect(n.cleanup).toHaveBeenCalledWith(5);
      expect(n.downloadImage).not.toHaveBeenCalled();
    });

    it('does not clean up the combiner after it was finalized, even if delivery then fails', async () => {
      n.downloadImage.mockRejectedValue(new Error('download blocked'));
      await expect(captureFullPageNativeAndDownload(5, {})).rejects.toThrow('download blocked');
      expect(n.cleanup).not.toHaveBeenCalled();
      expect(chromeMock.scripting.removeCSS).toHaveBeenCalled();
    });

    it('survives every cleanup step failing at once and still reports the original error', async () => {
      n.append.mockRejectedValue(new Error('original'));
      n.cleanup.mockRejectedValue(new Error('c1'));
      chromeMock.scripting.removeCSS.mockRejectedValue(new Error('c2'));
      n.sendTab.mockResolvedValueOnce({ ok: true, result: [] }).mockRejectedValue(new Error('c3'));
      await expect(captureFullPageNativeAndDownload(5, {})).rejects.toThrow('original');
    });
  });
});
