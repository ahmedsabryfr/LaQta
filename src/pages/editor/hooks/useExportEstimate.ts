// Estimated file size for the Export panel: a few tiles of the image are encoded at the output
// scale in the chosen format and quality, and a small render of the frame likewise. Runs a moment
// after the last change, only while the panel is open.
import { useEffect, useState } from 'react';
import type { ImageFormat } from '@/types/common';
import type { FrameExportSettings } from '@/types/settings';
import { getFramedImageExportOptions } from '@/shared/frameTokens';
import { canvasToBlob } from '../utils/imageSources';
import { imageFormatToMime } from '../utils/clipboardFormat';
import { estimateExportBytes, pickSampleTiles } from '../utils/exportEstimate';
import { getFrameInsets, renderFramePreview } from '../utils/framePreview';

const ESTIMATE_DELAY_MS = 300;
/** Width of the frame sample render. */
const FRAME_SAMPLE_WIDTH = 480;

interface UseExportEstimateParams {
  enabled: boolean;
  image: HTMLImageElement | null;
  imageWidth: number;
  imageHeight: number;
  outputWidth: number;
  outputHeight: number;
  format: ImageFormat;
  quality: number;
  frameSettings: FrameExportSettings;
  density: number;
}

const encodeSize = async (canvas: HTMLCanvasElement, format: ImageFormat, quality: number) => {
  const output = getFramedImageExportOptions(imageFormatToMime(format), quality);
  const blob = await canvasToBlob(canvas, output.mime, output.quality);
  return blob.size;
};

const measureImageBytesPerPixel = async ({
  image,
  imageWidth,
  outputWidth,
  outputHeight,
  format,
  quality,
}: UseExportEstimateParams & { image: HTMLImageElement }) => {
  const scale = outputWidth / Math.max(1, imageWidth);
  const tiles = pickSampleTiles(outputWidth, outputHeight);
  const canvas = document.createElement('canvas');
  let bytes = 0;
  let pixels = 0;
  try {
    for (const tile of tiles) {
      canvas.width = tile.width;
      canvas.height = tile.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        image,
        tile.x / scale,
        tile.y / scale,
        tile.width / scale,
        tile.height / scale,
        0,
        0,
        tile.width,
        tile.height
      );
      bytes += await encodeSize(canvas, format, quality);
      pixels += tile.width * tile.height;
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  return pixels > 0 ? bytes / pixels : null;
};

const measureFrameBytesPerPixel = async (params: UseExportEstimateParams) => {
  const { imageWidth, imageHeight, frameSettings, density, format, quality } = params;
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, FRAME_SAMPLE_WIDTH / Math.max(1, imageWidth));
    const layout = renderFramePreview({
      canvas,
      imageWidth,
      imageHeight,
      scale,
      frameSettings,
      density,
    });
    if (!layout) return null;
    const framePixels =
      layout.canvasWidth * layout.canvasHeight - layout.imageWidth * layout.imageHeight;
    if (framePixels <= 0) return null;
    // The cut-out page is transparent (or black in JPEG) and costs next to nothing.
    return (await encodeSize(canvas, format, quality)) / framePixels;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
};

const useExportEstimate = (params: UseExportEstimateParams): number | null => {
  const [bytes, setBytes] = useState<number | null>(null);
  const {
    enabled,
    image,
    imageWidth,
    imageHeight,
    outputWidth,
    outputHeight,
    format,
    quality,
    frameSettings,
    density,
  } = params;
  const frameKey = JSON.stringify(frameSettings);

  useEffect(() => {
    if (!enabled || !image || imageWidth <= 0 || outputWidth <= 0) {
      setBytes(null);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const settings = JSON.parse(frameKey) as FrameExportSettings;
      const input = {
        enabled,
        image,
        imageWidth,
        imageHeight,
        outputWidth,
        outputHeight,
        format,
        quality,
        frameSettings: settings,
        density,
      };
      void (async () => {
        try {
          const imageBpp = await measureImageBytesPerPixel(input);
          if (imageBpp === null || cancelled) return;
          let framePixels = 0;
          let frameBpp = 0;
          if (settings.frameEnabled) {
            const scale = outputWidth / imageWidth;
            const insets = getFrameInsets(imageWidth, imageHeight, settings, density);
            const framedWidth = outputWidth + (insets.left + insets.right) * scale;
            const framedHeight = outputHeight + (insets.top + insets.bottom) * scale;
            framePixels = framedWidth * framedHeight - outputWidth * outputHeight;
            frameBpp = (await measureFrameBytesPerPixel(input)) ?? 0;
          }
          if (cancelled) return;
          setBytes(
            estimateExportBytes({
              imagePixels: outputWidth * outputHeight,
              imageBytesPerPixel: imageBpp,
              framePixels,
              frameBytesPerPixel: frameBpp,
            })
          );
        } catch (error) {
          console.warn('Could not estimate the export size:', error);
          if (!cancelled) setBytes(null);
        }
      })();
    }, ESTIMATE_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    density,
    enabled,
    format,
    frameKey,
    image,
    imageHeight,
    imageWidth,
    outputHeight,
    outputWidth,
    quality,
  ]);

  return bytes;
};

export default useExportEstimate;
