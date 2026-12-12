// Zoom actions for the canvas: step in and out, fit, 1:1 and wheel zoom. Each zoom keeps an image
// point still on screen (the pointer for the wheel, the middle of the canvas otherwise).
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import {
  ZOOM_FIT,
  canShowOneToOne,
  getOneToOneScale,
  getScrollForAnchor,
  getStageOffsets,
  getZoomAnchor,
  stepZoomScale,
  toZoomPercent,
  wheelZoomScale,
  type StageInsets,
  type ZoomAnchor,
  type ZoomBounds,
  type ZoomState,
} from '../utils/zoomMath';

interface UseZoomControlsParams {
  containerRef: RefObject<HTMLDivElement | null>;
  zoom: ZoomState;
  setZoom: Dispatch<SetStateAction<ZoomState>>;
  displayScale: number;
  zoomBounds: ZoomBounds;
  stageWidth: number;
  stageHeight: number;
  devicePixelRatio: number;
  /** Space kept around the stage (the Export panel's frame preview). */
  stageInsets?: StageInsets;
}

const SCALE_EPSILON = 1e-6;

const useZoomControls = ({
  containerRef,
  zoom,
  setZoom,
  displayScale,
  zoomBounds,
  stageWidth,
  stageHeight,
  devicePixelRatio,
  stageInsets,
}: UseZoomControlsParams) => {
  const pendingAnchorRef = useRef<ZoomAnchor | null>(null);

  // Once the stage has its new size, scroll so the anchored image point is where it was.
  useLayoutEffect(() => {
    const anchor = pendingAnchorRef.current;
    const container = containerRef.current;
    if (!anchor || !container) return;
    pendingAnchorRef.current = null;
    const offset = getStageOffsets(
      stageWidth,
      stageHeight,
      container.clientWidth,
      container.clientHeight,
      stageInsets
    );
    const scroll = getScrollForAnchor(anchor, displayScale, offset);
    container.scrollLeft = scroll.left;
    container.scrollTop = scroll.top;
  }, [containerRef, displayScale, stageHeight, stageInsets, stageWidth]);

  /** Zooms to a display scale, keeping the image point under `view` (default: the middle). */
  const zoomToScale = useCallback(
    (scale: number, view?: { x: number; y: number }) => {
      if (Math.abs(scale - displayScale) < SCALE_EPSILON) {
        if (zoom.mode === 'fit') setZoom({ mode: 'scale', scale });
        return;
      }
      const container = containerRef.current;
      if (container) {
        const viewPoint = view ?? {
          x: container.clientWidth / 2,
          y: container.clientHeight / 2,
        };
        const offset = getStageOffsets(
          stageWidth,
          stageHeight,
          container.clientWidth,
          container.clientHeight,
          stageInsets
        );
        pendingAnchorRef.current = getZoomAnchor(
          viewPoint,
          { left: container.scrollLeft, top: container.scrollTop },
          offset,
          displayScale
        );
      }
      setZoom({ mode: 'scale', scale });
    },
    [containerRef, displayScale, setZoom, stageHeight, stageInsets, stageWidth, zoom.mode]
  );

  const zoomIn = useCallback(
    () => zoomToScale(stepZoomScale(displayScale, 1, devicePixelRatio, zoomBounds)),
    [devicePixelRatio, displayScale, zoomBounds, zoomToScale]
  );
  const zoomOut = useCallback(
    () => zoomToScale(stepZoomScale(displayScale, -1, devicePixelRatio, zoomBounds)),
    [devicePixelRatio, displayScale, zoomBounds, zoomToScale]
  );
  const zoomToFit = useCallback(() => {
    pendingAnchorRef.current = null;
    setZoom(ZOOM_FIT);
  }, [setZoom]);
  const oneToOneAvailable = canShowOneToOne(zoomBounds, devicePixelRatio);
  const zoomToActualSize = useCallback(() => {
    zoomToScale(Math.min(getOneToOneScale(devicePixelRatio), zoomBounds.max));
  }, [devicePixelRatio, zoomBounds.max, zoomToScale]);

  /** Ctrl/Cmd + wheel: zoom around the pointer. */
  const zoomWithWheel = useCallback(
    (clientX: number, clientY: number, deltaY: number) => {
      const container = containerRef.current;
      if (!container || deltaY === 0) return;
      const rect = container.getBoundingClientRect();
      zoomToScale(wheelZoomScale(displayScale, deltaY, zoomBounds), {
        x: clientX - rect.left,
        y: clientY - rect.top,
      });
    },
    [containerRef, displayScale, zoomBounds, zoomToScale]
  );

  const oneToOneScale = getOneToOneScale(devicePixelRatio);
  return {
    zoomPercent: toZoomPercent(displayScale, devicePixelRatio),
    isFit: zoom.mode === 'fit',
    isOneToOne: Math.abs(displayScale - oneToOneScale) < SCALE_EPSILON,
    oneToOneAvailable,
    canZoomIn: displayScale < zoomBounds.max - SCALE_EPSILON,
    canZoomOut: displayScale > zoomBounds.min + SCALE_EPSILON,
    zoomIn,
    zoomOut,
    zoomToFit,
    zoomToActualSize,
    zoomWithWheel,
  };
};

export type ZoomControls = ReturnType<typeof useZoomControls>;

export default useZoomControls;
