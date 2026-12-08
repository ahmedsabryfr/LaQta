import { useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import type { ColorSamplerMode, SampledImageColor, ColorSamplerPreview } from '@/types/annotation';
import { rgbaToHex, getSampleBounds } from '../utils/colorSampling';
import { clamp } from '../utils/editorMath';

interface UseImageColorSamplerProps {
  image: HTMLImageElement | null;
  imageWidth: number;
  imageHeight: number;
  displayScale: number;
}

interface UseImageColorSamplerReturn {
  mode: ColorSamplerMode;
  preview: ColorSamplerPreview | null;
  startSampling: () => void;
  cancelSampling: () => void;
  handleSamplerPointerMove: (stage: Konva.Stage, pointer: { x: number; y: number } | null) => void;
  handleSamplerClick: (
    stage: Konva.Stage,
    pointer: { x: number; y: number } | null
  ) => SampledImageColor | null;
}

const NEIGHBORHOOD_SIZE = 9;

const useImageColorSampler = ({
  image,
  imageWidth,
  imageHeight,
  displayScale,
}: UseImageColorSamplerProps): UseImageColorSamplerReturn => {
  const [mode, setMode] = useState<ColorSamplerMode>('idle');
  const [preview, setPreview] = useState<ColorSamplerPreview | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  // Build or rebuild the offscreen sampling canvas when the image changes
  useEffect(() => {
    if (!image || imageWidth <= 0 || imageHeight <= 0) {
      canvasRef.current = null;
      contextRef.current = null;
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      canvasRef.current = null;
      contextRef.current = null;
      return;
    }

    ctx.drawImage(image, 0, 0, imageWidth, imageHeight);
    canvasRef.current = canvas;
    contextRef.current = ctx;
  }, [image, imageWidth, imageHeight]);

  const startSampling = useCallback(() => {
    setMode('sampling');
    setPreview(null);
    lastPointerRef.current = null;
  }, []);

  const cancelSampling = useCallback(() => {
    setMode('idle');
    setPreview(null);
    lastPointerRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const readPixelAt = useCallback((imageX: number, imageY: number): SampledImageColor | null => {
    const ctx = contextRef.current;
    if (!ctx) return null;
    try {
      const data = ctx.getImageData(imageX, imageY, 1, 1).data;
      return {
        hex: rgbaToHex(data[0], data[1], data[2], data[3]),
        red: data[0],
        green: data[1],
        blue: data[2],
        alpha: data[3],
        imageX,
        imageY,
      };
    } catch {
      return null;
    }
  }, []);

  const buildPreview = useCallback(
    (
      imageX: number,
      imageY: number,
      clientX: number,
      clientY: number
    ): ColorSamplerPreview | null => {
      const ctx = contextRef.current;
      if (!ctx || imageWidth <= 0 || imageHeight <= 0) return null;

      const bounds = getSampleBounds(imageX, imageY, imageWidth, imageHeight, NEIGHBORHOOD_SIZE);
      try {
        const sampledData = ctx.getImageData(bounds.minX, bounds.minY, bounds.width, bounds.height);
        const imageData = ctx.createImageData(NEIGHBORHOOD_SIZE, NEIGHBORHOOD_SIZE);
        const half = Math.floor(NEIGHBORHOOD_SIZE / 2);
        const offsetX = half - (imageX - bounds.minX);
        const offsetY = half - (imageY - bounds.minY);

        for (let y = 0; y < sampledData.height; y += 1) {
          for (let x = 0; x < sampledData.width; x += 1) {
            const sourceIndex = (y * sampledData.width + x) * 4;
            const destinationIndex = ((y + offsetY) * NEIGHBORHOOD_SIZE + x + offsetX) * 4;
            imageData.data.set(
              sampledData.data.subarray(sourceIndex, sourceIndex + 4),
              destinationIndex
            );
          }
        }
        const centerPixel = readPixelAt(imageX, imageY);
        if (!centerPixel) return null;

        return {
          ...centerPixel,
          clientX,
          clientY,
          pixels: imageData,
        };
      } catch {
        return null;
      }
    },
    [imageWidth, imageHeight, readPixelAt]
  );

  const handleSamplerPointerMove = useCallback(
    (stage: Konva.Stage, pointer: { x: number; y: number } | null) => {
      if (mode !== 'sampling' || !stage || !pointer) return;

      const imageX = clamp(Math.round(pointer.x / displayScale), 0, Math.max(0, imageWidth - 1));
      const imageY = clamp(Math.round(pointer.y / displayScale), 0, Math.max(0, imageHeight - 1));

      lastPointerRef.current = { x: imageX, y: imageY };

      if (rafRef.current !== null) return;

      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const last = lastPointerRef.current;
        if (!last) return;
        const container = stage.container();
        const rect = container.getBoundingClientRect();
        const clientX = rect.left + pointer.x;
        const clientY = rect.top + pointer.y;
        const nextPreview = buildPreview(last.x, last.y, clientX, clientY);
        setPreview(nextPreview);
      });
    },
    [mode, displayScale, imageWidth, imageHeight, buildPreview]
  );

  const handleSamplerClick = useCallback(
    (_stage: Konva.Stage, pointer: { x: number; y: number } | null): SampledImageColor | null => {
      if (mode !== 'sampling' || !pointer) return null;

      const imageX = clamp(Math.round(pointer.x / displayScale), 0, Math.max(0, imageWidth - 1));
      const imageY = clamp(Math.round(pointer.y / displayScale), 0, Math.max(0, imageHeight - 1));

      const color = readPixelAt(imageX, imageY);
      if (color) {
        setMode('idle');
        setPreview(null);
      }
      return color;
    },
    [mode, displayScale, imageWidth, imageHeight, readPixelAt]
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return {
    mode,
    preview,
    startSampling,
    cancelSampling,
    handleSamplerPointerMove,
    handleSamplerClick,
  };
};

export default useImageColorSampler;
