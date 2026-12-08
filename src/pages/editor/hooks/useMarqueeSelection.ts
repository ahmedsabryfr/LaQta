// Drag on empty canvas with the select tool (or while Ctrl/Cmd holds select) to draw a selection
// rectangle. Every shape it touches is picked, grown to whole groups; Shift adds to the current
// selection. A press without a drag clears the selection. The gesture follows the window, so a
// release outside the stage still ends it.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { AnnotationShape } from '@/types/annotation';
import { isPastDragThreshold, type Point } from '../utils/drawGeometry';
import { getShapesInRect } from '../utils/selection';
import type { Bounds } from '../utils/shapeBounds';

interface UseMarqueeSelectionParams {
  shapesRef: MutableRefObject<AnnotationShape[]>;
  selectedIdsRef: RefObject<string[]>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  displayScale: number;
  getBounds: (shape: AnnotationShape) => Bounds | null;
}

export interface UseMarqueeSelectionReturn {
  /** The rectangle being dragged, in stage pixels; null when there is none. */
  marqueeRect: Bounds | null;
  /** Starts a marquee from a press on empty canvas. */
  startMarquee: (event: KonvaEventObject<MouseEvent>) => void;
}

const rectBetween = (a: Point, b: Point): Bounds => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(b.x - a.x),
  height: Math.abs(b.y - a.y),
});

const useMarqueeSelection = ({
  shapesRef,
  selectedIdsRef,
  setSelectedIds,
  displayScale,
  getBounds,
}: UseMarqueeSelectionParams): UseMarqueeSelectionReturn => {
  const [marqueeRect, setMarqueeRect] = useState<Bounds | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  // The release reads the latest scale and measurer, not the ones from the press.
  const latestRef = useRef({ displayScale, getBounds });
  latestRef.current = { displayScale, getBounds };

  useEffect(() => () => cleanupRef.current?.(), []);

  const startMarquee = useCallback(
    (event: KonvaEventObject<MouseEvent>) => {
      cleanupRef.current?.();
      const stage = event.target.getStage();
      const start = stage?.getPointerPosition();
      const additive = event.evt.shiftKey;
      const base = additive ? [...(selectedIdsRef.current ?? [])] : [];
      if (!additive) setSelectedIds([]);
      if (!stage || !start) return;

      let current: Point = start;
      let moved = false;

      const readPointer = (evt: PointerEvent) => {
        stage.setPointersPositions(evt);
        const pointer = stage.getPointerPosition();
        if (!pointer) return false;
        current = pointer;
        if (!moved && !isPastDragThreshold(start, pointer)) return false;
        moved = true;
        return true;
      };

      const handleMove = (evt: PointerEvent) => {
        if (readPointer(evt)) setMarqueeRect(rectBetween(start, current));
      };

      const finish = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('blur', cancel);
        cleanupRef.current = null;
        setMarqueeRect(null);
      };

      const cancel = () => finish();

      const handleUp = (evt: PointerEvent) => {
        readPointer(evt);
        finish();
        if (!moved) return;
        const scale = latestRef.current.displayScale || 1;
        const area = rectBetween(start, current);
        const imageRect = {
          x: area.x / scale,
          y: area.y / scale,
          width: area.width / scale,
          height: area.height / scale,
        };
        const hits = getShapesInRect(shapesRef.current, imageRect, latestRef.current.getBounds);
        setSelectedIds(additive ? [...base, ...hits.filter((id) => !base.includes(id))] : hits);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('blur', cancel);
      cleanupRef.current = finish;
    },
    [selectedIdsRef, setSelectedIds, shapesRef]
  );

  return { marqueeRect, startMarquee };
};

export default useMarqueeSelection;
