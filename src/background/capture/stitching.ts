// In-page canvas stitching of scrolled screenshots: init, append, finalize, cleanup.

import type { CombineScreenshotsOptions, ScreenshotData } from '@/types/background';

const resolveCanvasImageFormat = (imageFormat?: string) => {
  if (imageFormat === 'jpeg') return 'jpeg';
  if (imageFormat === 'webp') return 'webp';
  return 'png';
};

export const initializeScreenshotCombiner = async (
  tabId: number,
  firstScreenshotBase64: string,
  options: CombineScreenshotsOptions
): Promise<void> => {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: async (
      base64: string,
      combineOptions: {
        totalHeight: number;
        viewportWidth: number;
        viewportHeight: number;
        imageFormat?: string;
        crop?: { width: number; height: number; scale: number };
      }
    ) => {
      const base64ToBlobInPage = (payload: string, mime: string) => {
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
      };
      const loadDrawable = async (payload: string, mime: string) => {
        if (typeof createImageBitmap === 'function') {
          const bitmap = await createImageBitmap(base64ToBlobInPage(payload, mime));
          return {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            close: () => bitmap.close(),
          };
        }

        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to decode screenshot tile'));
          img.src = `data:${mime};base64,${payload}`;
        });
        return {
          source: img,
          width: img.width,
          height: img.height,
          close: () => {
            img.src = '';
          },
        };
      };
      const globalWindow = window as Window & {
        __laqtaStitch?: {
          canvas: HTMLCanvasElement;
          actualScale: number;
          scaledViewportHeight: number;
          imageFormat: 'png' | 'jpeg' | 'webp';
          lastScrollY: number;
          lastTileHeight: number;
          cropWidth?: number;
          cropHeight?: number;
        };
      };
      const { totalHeight, viewportWidth, viewportHeight, imageFormat, crop } = combineOptions;
      const resolvedFormat =
        imageFormat === 'jpeg' ? 'jpeg' : imageFormat === 'webp' ? 'webp' : 'png';

      if (globalWindow.__laqtaStitch) {
        globalWindow.__laqtaStitch.canvas.width = 0;
        globalWindow.__laqtaStitch.canvas.height = 0;
        delete globalWindow.__laqtaStitch;
      }

      const firstTile = await loadDrawable(base64, `image/${resolvedFormat}`);

      const actualScale = crop ? crop.scale : firstTile.width / viewportWidth;
      const tileWidth = crop ? Math.min(crop.width, firstTile.width) : firstTile.width;
      const tileHeight = crop ? Math.min(crop.height, firstTile.height) : firstTile.height;
      const scaledViewportHeight = Math.round(viewportHeight * actualScale);
      const scaledTotalHeight = Math.round(totalHeight * actualScale);
      const scaledViewportWidth = tileWidth;

      const canvas = document.createElement('canvas');
      canvas.width = scaledViewportWidth;
      canvas.height = scaledTotalHeight;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('Failed to get 2D context');
      }

      try {
        ctx.drawImage(firstTile.source, 0, 0, tileWidth, tileHeight, 0, 0, tileWidth, tileHeight);
        globalWindow.__laqtaStitch = {
          canvas,
          actualScale,
          scaledViewportHeight,
          imageFormat: resolvedFormat,
          lastScrollY: 0,
          lastTileHeight: tileHeight,
          cropWidth: crop ? tileWidth : undefined,
          cropHeight: crop ? tileHeight : undefined,
        };
      } finally {
        firstTile.close();
      }

      return { ok: true };
    },
    args: [firstScreenshotBase64, options],
  });

  if (!result?.result?.ok) {
    throw new Error('Failed to initialize screenshot combiner');
  }
};

export const appendScreenshotToCombiner = async (
  tabId: number,
  screenshotData: Pick<ScreenshotData, 'base64' | 'scrollY'>
): Promise<void> => {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: async (base64: string, scrollY: number) => {
      const base64ToBlobInPage = (payload: string, mime: string) => {
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
      };
      const loadDrawable = async (payload: string, mime: string) => {
        if (typeof createImageBitmap === 'function') {
          const bitmap = await createImageBitmap(base64ToBlobInPage(payload, mime));
          return {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            close: () => bitmap.close(),
          };
        }

        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to decode screenshot tile'));
          img.src = `data:${mime};base64,${payload}`;
        });
        return {
          source: img,
          width: img.width,
          height: img.height,
          close: () => {
            img.src = '';
          },
        };
      };
      const globalWindow = window as Window & {
        __laqtaStitch?: {
          canvas: HTMLCanvasElement;
          actualScale: number;
          scaledViewportHeight: number;
          imageFormat: 'png' | 'jpeg' | 'webp';
          lastScrollY: number;
          lastTileHeight: number;
          cropWidth?: number;
          cropHeight?: number;
        };
      };
      const state = globalWindow.__laqtaStitch;
      if (!state) {
        throw new Error('Screenshot combiner was not initialized');
      }

      const ctx = state.canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to get combiner context');
      }

      const tile = await loadDrawable(base64, `image/${state.imageFormat}`);
      try {
        const scaledScrollY = Math.round(scrollY * state.actualScale);
        const previousScaledScrollY = Math.round(state.lastScrollY * state.actualScale);
        let yPosition = scaledScrollY;
        let sourceY = 0;
        const tileWidth = state.cropWidth ? Math.min(state.cropWidth, tile.width) : tile.width;
        const tileHeight = state.cropHeight ? Math.min(state.cropHeight, tile.height) : tile.height;
        let sourceHeight = tileHeight;
        // Use the previous tile's real pixel height: with fractional DPR it can differ
        // from round(viewportHeight * scale), which would leave 1px seams.
        const previousBottom = previousScaledScrollY + state.lastTileHeight;
        const overlap = previousBottom - scaledScrollY;

        if (overlap > 0) {
          sourceY = overlap;
          sourceHeight = tileHeight - overlap;
          yPosition = previousBottom;
        }

        if (sourceHeight > 0) {
          ctx.drawImage(
            tile.source,
            0,
            sourceY,
            tileWidth,
            sourceHeight,
            0,
            yPosition,
            tileWidth,
            sourceHeight
          );
        }

        state.lastScrollY = scrollY;
        state.lastTileHeight = tileHeight;
      } finally {
        tile.close();
      }
      return { ok: true };
    },
    args: [screenshotData.base64, screenshotData.scrollY],
  });

  if (!result?.result?.ok) {
    throw new Error('Failed to append screenshot tile');
  }
};

export const finalizeScreenshotCombiner = async (
  tabId: number,
  imageFormat?: string
): Promise<string> => {
  const outputFormat = resolveCanvasImageFormat(imageFormat);
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: async (format: 'png' | 'jpeg' | 'webp') => {
      const globalWindow = window as Window & {
        __laqtaStitch?: {
          canvas: HTMLCanvasElement;
        };
      };
      const state = globalWindow.__laqtaStitch;
      if (!state) {
        throw new Error('Screenshot combiner was not initialized');
      }

      const combinedBlob = await new Promise<Blob>((resolve, reject) => {
        state.canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
              return;
            }
            reject(new Error('Canvas export returned an empty blob'));
          },
          `image/${format}`,
          0.95
        );
      });

      state.canvas.width = 0;
      state.canvas.height = 0;
      delete globalWindow.__laqtaStitch;

      const bytes = new Uint8Array(await combinedBlob.arrayBuffer());
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.subarray(i, i + chunkSize);
        binary += String.fromCharCode(...chunk);
      }

      return btoa(binary);
    },
    args: [outputFormat],
  });

  if (!result?.result) {
    throw new Error('Failed to finalize screenshot combiner');
  }

  return result.result;
};

export const cleanupScreenshotCombiner = async (tabId: number): Promise<void> => {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const globalWindow = window as Window & {
        __laqtaStitch?: {
          canvas: HTMLCanvasElement;
        };
      };
      if (!globalWindow.__laqtaStitch) return;
      globalWindow.__laqtaStitch.canvas.width = 0;
      globalWindow.__laqtaStitch.canvas.height = 0;
      delete globalWindow.__laqtaStitch;
    },
  });
};
