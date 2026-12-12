import { MINIMAP_WIDTH } from '../constants';
import type { ImageSize, ImageSnapshot } from '@/types/annotation';

export const loadImageFromUrl = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image source'));
    image.src = src;
  });

export const base64ToBlob = (base64: string, mime: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mime });
};

export const canvasToBlob = (canvas: HTMLCanvasElement, mime: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas export produced no blob'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });

const resetCanvas = (canvas: HTMLCanvasElement) => {
  canvas.width = 0;
  canvas.height = 0;
};

export const createPreviewUrl = async (
  source: CanvasImageSource,
  imageSize: ImageSize,
  maxWidth = MINIMAP_WIDTH
) => {
  const previewScale = Math.min(1, maxWidth / Math.max(1, imageSize.width));
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = Math.max(1, Math.round(imageSize.width * previewScale));
  previewCanvas.height = Math.max(1, Math.round(imageSize.height * previewScale));

  const previewContext = previewCanvas.getContext('2d');
  if (!previewContext) {
    resetCanvas(previewCanvas);
    throw new Error('Failed to create preview context');
  }

  previewContext.drawImage(source, 0, 0, previewCanvas.width, previewCanvas.height);
  const previewBlob = await canvasToBlob(previewCanvas, 'image/png');
  resetCanvas(previewCanvas);
  return URL.createObjectURL(previewBlob);
};

export const disposeImageSnapshot = (snapshot?: ImageSnapshot | null) => {
  if (!snapshot?.revokeUrls) return;
  if (snapshot.objectUrl) {
    URL.revokeObjectURL(snapshot.objectUrl);
  }
  if (snapshot.previewUrl) {
    URL.revokeObjectURL(snapshot.previewUrl);
  }
};
