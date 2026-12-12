import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_CAPTURE_VISIBLE_TAB_RETRIES,
  MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS,
} from '@/shared/captureTiming';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

const v = vi.hoisted(() => ({
  delay: vi.fn(),
  setDeviceMetrics: vi.fn(),
  sendDebuggerCommand: vi.fn(),
  getCurrentViewportMetrics: vi.fn(),
}));

vi.mock('@/background/device', () => ({
  delay: v.delay,
  setDeviceMetrics: v.setDeviceMetrics,
  sendDebuggerCommand: v.sendDebuggerCommand,
  getCurrentViewportMetrics: v.getCurrentViewportMetrics,
  isSelfDetach: () => false,
}));

import { captureVisibleTabImage, getWindowId } from '@/background/capture/visibleTab';
import { captureRectAt4k, captureScreenshotHighQuality } from '@/background/capture/screenshot';
import { activeOperations } from '@/background/operations';

type Extra = {
  tabs: { captureVisibleTab: ReturnType<typeof vi.fn> };
  windows: { WINDOW_ID_CURRENT: number };
};
let chromeMock: ChromeMock & Extra;

beforeEach(() => {
  chromeMock = installChromeMock() as ChromeMock & Extra;
  chromeMock.tabs.captureVisibleTab = vi.fn(async () => 'data:image/png;base64,QUJD');
  chromeMock.windows = { WINDOW_ID_CURRENT: -2 };
  chromeMock.tabs.get.mockResolvedValue({ id: 1, active: true, windowId: 9 });
  Object.values(v).forEach((fn) => fn.mockReset());
  v.delay.mockResolvedValue(undefined);
  v.setDeviceMetrics.mockResolvedValue(undefined);
  activeOperations.clear();
});

describe('captureVisibleTabImage', () => {
  it('returns the base64 payload without the data-URL prefix and passes format/quality', async () => {
    const out = await captureVisibleTabImage(9, 1, { imageFormat: 'jpeg', imageQuality: 80 });
    expect(out).toBe('QUJD');
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenCalledWith(9, {
      format: 'jpeg',
      quality: 80,
    });
  });

  it('defaults to png at the default quality (95), and keeps an explicit quality of 0', async () => {
    await captureVisibleTabImage(9, 1, {});
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenLastCalledWith(9, {
      format: 'png',
      quality: 95,
    });
    await captureVisibleTabImage(9, 1, { imageQuality: 0 });
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenLastCalledWith(9, {
      format: 'png',
      quality: 0,
    });
  });

  it('retries a rate-limit error with growing backoff and then succeeds', async () => {
    chromeMock.tabs.captureVisibleTab
      .mockRejectedValueOnce(new Error('MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota exceeded'))
      .mockRejectedValueOnce(new Error('Too many calls'))
      .mockResolvedValueOnce('data:image/png;base64,REVG');
    await expect(captureVisibleTabImage(9, 1, {})).resolves.toBe('REVG');
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenCalledTimes(3);
    const backoffs = v.delay.mock.calls
      .map((c) => c[0])
      .filter((ms) => ms % MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS === 0 && ms > 0);
    expect(backoffs).toEqual(expect.arrayContaining([MIN_CAPTURE_VISIBLE_TAB_INTERVAL_MS]));
  });

  it('gives up after the maximum number of retries and surfaces the quota error', async () => {
    chromeMock.tabs.captureVisibleTab.mockRejectedValue(new Error('quota exceeded'));
    await expect(captureVisibleTabImage(9, 1, {})).rejects.toThrow('quota exceeded');
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenCalledTimes(
      MAX_CAPTURE_VISIBLE_TAB_RETRIES + 1
    );
  });

  it('does not retry non-quota errors', async () => {
    chromeMock.tabs.captureVisibleTab.mockRejectedValue(new Error('Cannot access contents'));
    await expect(captureVisibleTabImage(9, 1, {})).rejects.toThrow('Cannot access contents');
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenCalledTimes(1);
  });

  it('refuses to capture when the user switched tabs (would screenshot the wrong page)', async () => {
    chromeMock.tabs.get.mockResolvedValue({ id: 1, active: false, windowId: 9 });
    await expect(captureVisibleTabImage(9, 1, {})).rejects.toMatchObject({
      code: 'CAPTURE_FAILED',
      severity: 'warning',
    });
    expect(chromeMock.tabs.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('refuses to capture when the tab moved to another window', async () => {
    chromeMock.tabs.get.mockResolvedValue({ id: 1, active: true, windowId: 77 });
    await expect(captureVisibleTabImage(9, 1, {})).rejects.toMatchObject({
      code: 'CAPTURE_FAILED',
    });
    expect(chromeMock.tabs.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('reports a closed tab as TAB_CLOSED', async () => {
    chromeMock.tabs.get.mockRejectedValue(new Error('No tab with id: 1'));
    await expect(captureVisibleTabImage(9, 1, {})).rejects.toMatchObject({ code: 'TAB_CLOSED' });
  });

  it('stops before capturing when the operation was cancelled', async () => {
    activeOperations.set(1, { cancelled: true, type: 'x' });
    await expect(captureVisibleTabImage(9, 1, {})).rejects.toMatchObject({
      code: 'CAPTURE_CANCELLED',
    });
    expect(chromeMock.tabs.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('serializes concurrent captures so calls never overlap', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    chromeMock.tabs.captureVisibleTab.mockImplementation(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      return 'data:image/png;base64,QQ==';
    });
    await Promise.all([1, 2, 3].map(() => captureVisibleTabImage(9, 1, {})));
    expect(maxInFlight).toBe(1);
    expect(chromeMock.tabs.captureVisibleTab).toHaveBeenCalledTimes(3);
  });

  it('keeps the queue alive after a failed capture and returns each caller its own image', async () => {
    chromeMock.tabs.captureVisibleTab
      .mockRejectedValueOnce(new Error('Cannot access contents'))
      .mockResolvedValueOnce('data:image/png;base64,Mg==')
      .mockResolvedValueOnce('data:image/png;base64,Mw==');
    const results = await Promise.allSettled([
      captureVisibleTabImage(9, 1, {}),
      captureVisibleTabImage(9, 1, {}),
      captureVisibleTabImage(9, 1, {}),
    ]);
    expect(results[0].status).toBe('rejected');
    expect(results[1]).toEqual({ status: 'fulfilled', value: 'Mg==' });
    expect(results[2]).toEqual({ status: 'fulfilled', value: 'Mw==' });
  });

  it('accepts a payload that is already bare base64', async () => {
    chromeMock.tabs.captureVisibleTab.mockResolvedValue('QUJD');
    await expect(captureVisibleTabImage(9, 1, {})).resolves.toBe('QUJD');
  });
});

describe('getWindowId', () => {
  it('uses the tab window, and falls back to the current window', async () => {
    chromeMock.tabs.get.mockResolvedValue({ windowId: 4 });
    await expect(getWindowId(1)).resolves.toBe(4);
    chromeMock.tabs.get.mockResolvedValue({});
    await expect(getWindowId(1)).resolves.toBe(-2);
  });
});

describe('captureScreenshotHighQuality', () => {
  beforeEach(() => {
    v.sendDebuggerCommand.mockResolvedValue({ data: 'IMG' });
  });

  it('applies device metrics (width, height, DPR) before capturing when there is no clip', async () => {
    await captureScreenshotHighQuality({ tabId: 1 }, { width: 800, height: 600, scale: 3 });
    expect(v.setDeviceMetrics).toHaveBeenCalledWith(
      { tabId: 1 },
      { width: 800, height: 600, scale: 3, mobile: false }
    );
    expect(v.sendDebuggerCommand.mock.calls[0][1]).toBe('Page.captureScreenshot');
  });

  it('skips metrics emulation for a clipped capture and fills in clip defaults', async () => {
    await captureScreenshotHighQuality(
      { tabId: 1 },
      {
        width: 800,
        height: 600,
        scale: 2,
        clip: { x: 0, y: 5, width: 0, height: 0, scale: 0 } as never,
      }
    );
    expect(v.setDeviceMetrics).not.toHaveBeenCalled();
    expect(v.sendDebuggerCommand.mock.calls[0][2].clip).toEqual({
      x: 0,
      y: 5,
      width: 800,
      height: 600,
      scale: 2,
    });
  });

  it('defaults to scale 1 and the default image quality when none is given', async () => {
    await captureScreenshotHighQuality({ tabId: 1 }, {});
    expect(v.setDeviceMetrics).toHaveBeenCalledWith(
      { tabId: 1 },
      expect.objectContaining({ scale: 1 })
    );
    expect(v.sendDebuggerCommand.mock.calls[0][2].quality).toBe(95);
  });

  it('normalizes the image format (jpg -> jpeg) and defaults to jpeg', async () => {
    await captureScreenshotHighQuality({ tabId: 1 }, { imageFormat: 'jpg' as never });
    expect(v.sendDebuggerCommand.mock.calls[0][2].format).toBe('jpeg');
    await captureScreenshotHighQuality({ tabId: 1 }, {});
    expect(v.sendDebuggerCommand.mock.calls[1][2].format).toBe('jpeg');
  });

  it('waits the settle delay only when requested', async () => {
    await captureScreenshotHighQuality({ tabId: 1 }, {});
    expect(v.delay).not.toHaveBeenCalled();
    await captureScreenshotHighQuality({ tabId: 1 }, { delayMs: 150 });
    expect(v.delay).toHaveBeenCalledWith(150);
  });
});

describe('captureRectAt4k', () => {
  const viewport = { scrollX: 100, scrollY: 200, width: 1000, height: 800 };
  beforeEach(() => {
    v.sendDebuggerCommand.mockResolvedValue({ data: 'IMG' });
    v.getCurrentViewportMetrics.mockResolvedValue(viewport);
  });
  const shot = () => v.sendDebuggerCommand.mock.calls[0][2];

  it('captures within the viewport without capturing beyond it', async () => {
    const out = await captureRectAt4k({ tabId: 1 }, { x: 150, y: 250, width: 100, height: 100 });
    expect(shot().captureBeyondViewport).toBe(false);
    expect(shot().clip).toMatchObject({ x: 150, y: 250, width: 100, height: 100 });
    expect(out).toMatchObject({ base64: 'IMG', width: 100, height: 100 });
  });

  it.each([
    ['left of', { x: 50, y: 250, width: 100, height: 100 }],
    ['above', { x: 150, y: 150, width: 100, height: 100 }],
    ['right of', { x: 1000, y: 250, width: 200, height: 100 }],
    ['below', { x: 150, y: 950, width: 100, height: 100 }],
  ])('captures beyond the viewport when the rect sticks out %s it', async (_n, rect) => {
    await captureRectAt4k({ tabId: 1 }, rect);
    expect(shot().captureBeyondViewport).toBe(true);
  });

  it('returns the scale it used, defaulting to the good preset and respecting limits', async () => {
    const rect = { x: 150, y: 250, width: 100, height: 100 };
    const def = await captureRectAt4k({ tabId: 1 }, rect);
    expect(def.scale).toBe(4);
    expect(shot().clip.scale).toBe(4);
    const huge = await captureRectAt4k(
      { tabId: 1 },
      { x: 0, y: 0, width: 1000, height: 40_000 },
      { qualityPreset: 'super' }
    );
    expect(huge.scale).toBeLessThan(1);
  });

  it('treats a rect exactly filling the viewport as inside it', async () => {
    await captureRectAt4k({ tabId: 1 }, { x: 100, y: 200, width: 1000, height: 800 });
    expect(shot().captureBeyondViewport).toBe(false);
  });

  it('captures beyond the viewport when the viewport cannot be read', async () => {
    v.getCurrentViewportMetrics.mockRejectedValue(new Error('tab gone'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await captureRectAt4k({ tabId: 1 }, { x: 150, y: 250, width: 100, height: 100 });
    expect(shot().captureBeyondViewport).toBe(true);
  });

  it('returns the CSS size of the rect as the output size and scales the clip', async () => {
    const out = await captureRectAt4k(
      { tabId: 1 },
      { x: 150, y: 250, width: 100.9, height: 50.2 },
      { qualityPreset: 'standard' }
    );
    expect(out.width).toBe(100);
    expect(out.height).toBe(50);
    expect(shot().clip.scale).toBe(2.5);
    expect(out.scale).toBe(2.5);
  });
});
