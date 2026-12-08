// Draws the export's frame (or the unframed watermark) around and over the stage while the
// Export tab is open. A plain canvas with pointer-events off, outside Konva: it cannot reach an
// export and does not redraw when annotations change.
import { useEffect, useRef, useState } from 'react';
import type { FrameExportSettings } from '@/types/settings';
import type { FrameMetadata } from '@/shared/frame/types';
import {
  getFrameInsets,
  getPreviewScale,
  renderFramePreview,
  renderWatermarkPreview,
} from '../utils/framePreview';

/** Wait after a zoom step before redrawing at the new resolution; the old one is CSS-scaled. */
const ZOOM_REDRAW_DELAY_MS = 150;

export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ExportPreviewOverlayProps {
  stage: StageRect;
  imageWidth: number;
  imageHeight: number;
  displayScale: number;
  devicePixelRatio: number;
  frameSettings: FrameExportSettings;
  density: number;
  metadata: FrameMetadata;
  /** The export's size; the unframed watermark is sized from it. */
  outputWidth: number;
  outputHeight: number;
}

interface DrawnFrame {
  canvasWidth: number;
  imageX: number;
  imageY: number;
  pageWidth: number;
}

const ExportPreviewOverlay = ({
  stage,
  imageWidth,
  imageHeight,
  displayScale,
  devicePixelRatio,
  frameSettings,
  density,
  metadata,
  outputWidth,
  outputHeight,
}: ExportPreviewOverlayProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawn, setDrawn] = useState<DrawnFrame | null>(null);
  const settingsKey = JSON.stringify(frameSettings);
  const metadataKey = JSON.stringify(metadata);
  const lastContentKeyRef = useRef('');
  const framed = frameSettings.frameEnabled;
  const showWatermark = !framed && frameSettings.watermarkEnabled;

  const insets = framed
    ? getFrameInsets(imageWidth, imageHeight, frameSettings, density)
    : { left: 0, top: 0, right: 0, bottom: 0 };
  const scale = getPreviewScale(
    imageWidth + insets.left + insets.right,
    imageHeight + insets.top + insets.bottom,
    displayScale,
    devicePixelRatio
  );
  // Redraw on small zoom changes only once they add up; settings changes redraw at once.
  const scaleKey = Math.round(Math.log2(scale) * 8);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || (!framed && !showWatermark)) return undefined;
    const contentKey = `${settingsKey}|${metadataKey}|${imageWidth}x${imageHeight}|${density}|${outputWidth}x${outputHeight}`;
    const contentChanged = contentKey !== lastContentKeyRef.current;
    lastContentKeyRef.current = contentKey;
    const draw = () => {
      if (framed) {
        const layout = renderFramePreview({
          canvas,
          imageWidth,
          imageHeight,
          scale,
          frameSettings: JSON.parse(settingsKey) as FrameExportSettings,
          density,
          metadata: JSON.parse(metadataKey) as FrameMetadata,
        });
        setDrawn(
          layout && {
            canvasWidth: layout.canvasWidth,
            imageX: layout.imageX,
            imageY: layout.imageY,
            pageWidth: layout.imageWidth,
          }
        );
      } else {
        renderWatermarkPreview({
          canvas,
          width: imageWidth * scale,
          height: imageHeight * scale,
          outputWidth,
          outputHeight,
        });
        setDrawn(null);
      }
    };
    if (contentChanged) {
      draw();
      return undefined;
    }
    const timer = window.setTimeout(draw, ZOOM_REDRAW_DELAY_MS);
    return () => window.clearTimeout(timer);
    // scale is read through scaleKey so tiny zoom steps do not redraw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    density,
    framed,
    imageHeight,
    imageWidth,
    metadataKey,
    outputHeight,
    outputWidth,
    scaleKey,
    settingsKey,
    showWatermark,
  ]);

  if (!framed && !showWatermark) return null;

  if (!framed) {
    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="export-preview-watermark"
        className="pointer-events-none absolute"
        style={{ left: stage.left, top: stage.top, width: stage.width, height: stage.height }}
      />
    );
  }

  // Place the drawn frame so its page hole lands exactly on the stage, at whatever zoom it
  // was drawn: a redraw pending after a zoom step is just scaled meanwhile.
  const cssPerPixel = drawn ? stage.width / Math.max(1e-9, drawn.pageWidth) : 0;
  const style = drawn
    ? {
        left: stage.left - drawn.imageX * cssPerPixel,
        top: stage.top - drawn.imageY * cssPerPixel,
        width: drawn.canvasWidth * cssPerPixel,
      }
    : { visibility: 'hidden' as const };

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="export-preview-frame"
      className="pointer-events-none absolute max-w-none"
      style={style}
    />
  );
};

export default ExportPreviewOverlay;
