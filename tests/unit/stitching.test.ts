import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendScreenshotToCombiner,
  cleanupScreenshotCombiner,
  finalizeScreenshotCombiner,
  initializeScreenshotCombiner,
} from '@/background/capture/stitching';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

interface DrawCall {
  args: number[];
}

/**
 * The stitcher runs its logic via chrome.scripting.executeScript inside the page. Here the
 * injected function runs in-process against a fake window/document/canvas, so tile placement
 * can be asserted from the recorded drawImage calls.
 */
const setupPage = (tiles: Array<{ width: number; height: number }>) => {
  const draws: DrawCall[] = [];
  const canvases: Array<{ width: number; height: number }> = [];
  const win: Record<string, unknown> = {};
  let tileIndex = 0;
  const closed: number[] = [];

  vi.stubGlobal('window', win);
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: (_src: unknown, ...rest: number[]) => draws.push({ args: rest }),
        }),
        toBlob: (cb: (b: Blob | null) => void) => cb(new Blob([new Uint8Array([1, 2, 3])])),
      };
      canvases.push(canvas);
      return canvas;
    },
  });
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => {
      const idx = tileIndex++;
      const dims = tiles[Math.min(idx, tiles.length - 1)];
      return { ...dims, close: () => closed.push(idx) };
    })
  );
  return { draws, canvases, win, closed };
};

let chromeMock: ChromeMock;
beforeEach(() => {
  chromeMock = installChromeMock();
  chromeMock.scripting.executeScript.mockImplementation(
    async ({ func, args }: { func: (...a: unknown[]) => unknown; args?: unknown[] }) => [
      { result: await func(...(args ?? [])) },
    ]
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const b64 = btoa('tile');

describe('initializeScreenshotCombiner', () => {
  it('sizes the canvas from the first tile scale (device pixel ratio) and draws it at the origin', async () => {
    // viewport 1000x500 CSS px captured at 2x -> 2000x1000 tile; page is 1500 CSS px tall.
    const page = setupPage([{ width: 2000, height: 1000 }]);
    await initializeScreenshotCombiner(1, b64, {
      totalHeight: 1500,
      viewportWidth: 1000,
      viewportHeight: 500,
    });
    expect(page.canvases[0]).toMatchObject({ width: 2000, height: 3000 });
    expect(page.draws[0].args).toEqual([0, 0, 2000, 1000, 0, 0, 2000, 1000]);
    expect(page.closed).toEqual([0]);
  });

  it('uses the crop scale and clamps the tile to the crop size', async () => {
    const page = setupPage([{ width: 2000, height: 1000 }]);
    await initializeScreenshotCombiner(1, b64, {
      totalHeight: 1000,
      viewportWidth: 1000,
      viewportHeight: 500,
      crop: { width: 1900, height: 900, scale: 3 },
    });
    expect(page.canvases[0]).toMatchObject({ width: 1900, height: 3000 });
    expect(page.draws[0].args).toEqual([0, 0, 1900, 900, 0, 0, 1900, 900]);
  });

  it('replaces a stale combiner left from an aborted capture', async () => {
    const page = setupPage([{ width: 100, height: 100 }]);
    const stale = { width: 50, height: 50 };
    page.win.__laqtaStitch = { canvas: stale };
    await initializeScreenshotCombiner(1, b64, {
      totalHeight: 100,
      viewportWidth: 100,
      viewportHeight: 100,
    });
    expect(stale).toEqual({ width: 0, height: 0 });
    expect((page.win.__laqtaStitch as { canvas: unknown }).canvas).not.toBe(stale);
  });

  it('throws when the page script reports failure', async () => {
    setupPage([{ width: 10, height: 10 }]);
    chromeMock.scripting.executeScript.mockResolvedValueOnce([{ result: undefined }]);
    await expect(
      initializeScreenshotCombiner(1, b64, { totalHeight: 1, viewportWidth: 1, viewportHeight: 1 })
    ).rejects.toThrow('Failed to initialize screenshot combiner');
  });
});

describe('appendScreenshotToCombiner', () => {
  const init = async (tiles: Array<{ width: number; height: number }>, totalHeight: number) => {
    const page = setupPage(tiles);
    await initializeScreenshotCombiner(1, b64, {
      totalHeight,
      viewportWidth: 1000,
      viewportHeight: 500,
    });
    page.draws.length = 0;
    return page;
  };

  it('throws if the combiner was never initialized', async () => {
    setupPage([{ width: 10, height: 10 }]);
    await expect(appendScreenshotToCombiner(1, { base64: b64, scrollY: 0 })).rejects.toThrow(
      'not initialized'
    );
  });

  it('places a non-overlapping tile directly at its scroll offset', async () => {
    const page = await init([{ width: 1000, height: 500 }], 1500);
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 500 });
    expect(page.draws[0].args).toEqual([0, 0, 1000, 500, 0, 500, 1000, 500]);
  });

  it('trims the overlapping rows so tiles do not draw over each other', async () => {
    const page = await init([{ width: 1000, height: 500 }], 1500);
    // previous tile covers 0..500, new tile starts at 400 -> 100px overlap
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 400 });
    expect(page.draws[0].args).toEqual([0, 100, 1000, 400, 0, 500, 1000, 400]);
  });

  it('handles the last-tile remainder: a scroll clamped by the page end leaves a large overlap', async () => {
    const page = await init([{ width: 1000, height: 500 }], 1200);
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 450 });
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 700 });
    // previous bottom = 450 + 500 = 950, tile at 700 -> overlap 250, only the bottom 250 rows are new
    const last = page.draws[page.draws.length - 1].args;
    expect(last).toEqual([0, 250, 1000, 250, 0, 950, 1000, 250]);
  });

  it('skips drawing when the tile is fully covered by the previous one', async () => {
    const page = await init([{ width: 1000, height: 500 }], 1500);
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 0 });
    expect(page.draws).toHaveLength(0);
    expect(page.closed).toContain(1);
  });

  it('scales scroll offsets by device pixel ratio', async () => {
    // 2x capture: tile is 2000x1000, scrollY of 500 CSS px = 1000 device px
    const page = await init([{ width: 2000, height: 1000 }], 1500);
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 500 });
    expect(page.draws[0].args).toEqual([0, 0, 2000, 1000, 0, 1000, 2000, 1000]);
  });

  it('uses the real previous tile height so fractional DPR leaves no seam', async () => {
    // viewport 500 @1.5x ~ 750; the browser returned 751 rows for the first tile
    const page = await init(
      [
        { width: 1500, height: 751 },
        { width: 1500, height: 750 },
      ],
      1000
    );
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 500 });
    // scaled scroll 750, previous bottom 751 -> 1px overlap trimmed, no gap
    expect(page.draws[0].args).toEqual([0, 1, 1500, 749, 0, 751, 1500, 749]);
  });

  it('clamps tile width to the crop recorded at init', async () => {
    const page = setupPage([{ width: 2000, height: 1000 }]);
    await initializeScreenshotCombiner(1, b64, {
      totalHeight: 1000,
      viewportWidth: 1000,
      viewportHeight: 500,
      crop: { width: 1900, height: 1000, scale: 2 },
    });
    page.draws.length = 0;
    await appendScreenshotToCombiner(1, { base64: b64, scrollY: 500 });
    expect(page.draws[0].args[2]).toBe(1900);
  });

  it('throws when the page script reports failure', async () => {
    setupPage([{ width: 10, height: 10 }]);
    chromeMock.scripting.executeScript.mockResolvedValueOnce([{ result: undefined }]);
    await expect(appendScreenshotToCombiner(1, { base64: b64, scrollY: 0 })).rejects.toThrow(
      'Failed to append screenshot tile'
    );
  });
});

describe('finalize and cleanup', () => {
  it('finalize returns base64, requests the right mime and frees the canvas', async () => {
    const page = setupPage([{ width: 10, height: 10 }]);
    const requested = vi.fn();
    await initializeScreenshotCombiner(1, b64, {
      totalHeight: 10,
      viewportWidth: 10,
      viewportHeight: 10,
    });
    const canvas = (page.win.__laqtaStitch as { canvas: Record<string, unknown> }).canvas;
    canvas.toBlob = (cb: (b: Blob) => void, type: string, quality: number) => {
      requested(type, quality);
      cb(new Blob([new Uint8Array([1, 2, 3])]));
    };
    const out = await finalizeScreenshotCombiner(1, 'webp');
    expect(out).toBe(btoa(String.fromCharCode(1, 2, 3)));
    expect(requested).toHaveBeenCalledWith('image/webp', 0.95);
    expect(canvas.width).toBe(0);
    expect(page.win.__laqtaStitch).toBeUndefined();
  });

  it('finalize falls back to png for unknown formats', async () => {
    const page = setupPage([{ width: 10, height: 10 }]);
    await initializeScreenshotCombiner(1, b64, {
      totalHeight: 10,
      viewportWidth: 10,
      viewportHeight: 10,
    });
    const requested = vi.fn();
    (page.win.__laqtaStitch as { canvas: Record<string, unknown> }).canvas.toBlob = (
      cb: (b: Blob) => void,
      type: string
    ) => {
      requested(type);
      cb(new Blob([new Uint8Array([9])]));
    };
    await finalizeScreenshotCombiner(1, 'bmp');
    expect(requested).toHaveBeenCalledWith('image/png');
  });

  it('finalize rejects when the combiner is missing or the blob is empty', async () => {
    const page = setupPage([{ width: 10, height: 10 }]);
    await expect(finalizeScreenshotCombiner(1)).rejects.toThrow('not initialized');
    page.win.__laqtaStitch = {
      canvas: { width: 1, height: 1, toBlob: (cb: (b: null) => void) => cb(null) },
    };
    await expect(finalizeScreenshotCombiner(1)).rejects.toThrow('empty blob');
  });

  it('cleanup is a no-op without a combiner and frees an existing one', async () => {
    const page = setupPage([{ width: 10, height: 10 }]);
    await expect(cleanupScreenshotCombiner(1)).resolves.toBeUndefined();
    const canvas = { width: 5, height: 5 };
    page.win.__laqtaStitch = { canvas };
    await cleanupScreenshotCombiner(1);
    expect(canvas).toEqual({ width: 0, height: 0 });
    expect(page.win.__laqtaStitch).toBeUndefined();
  });
});
