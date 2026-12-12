// Arrow-key nudge: applies moves live, then commits them to history after a short delay.
// Every selected shape moves together, except locked ones; the whole run is one commit.
import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AnnotationShape, ImageSnapshot } from '@/types/annotation';
import { moveShape } from '../utils/editorMath';

interface UseNudgeParams {
  selectedIds: string[];
  isCropTool: boolean;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  setShapes: Dispatch<SetStateAction<AnnotationShape[]>>;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
}

export interface UseNudgeReturn {
  cancelPendingNudgeCommit: () => void;
  /** Commits a pending nudge immediately. Returns false when there was nothing pending. */
  flushPendingNudgeCommit: () => boolean;
  handleNudgeSelected: (dx: number, dy: number) => void;
}

interface NudgeState {
  /** The moving ids joined, so a different selection starts a new run. */
  key: string;
  bases: Map<string, AnnotationShape>;
  dx: number;
  dy: number;
}

const useNudge = ({
  selectedIds,
  isCropTool,
  shapesRef,
  setShapes,
  commitShapesWithImage,
}: UseNudgeParams): UseNudgeReturn => {
  const nudgeStateRef = useRef<NudgeState | null>(null);
  const nudgeTimerRef = useRef<number | null>(null);
  const cancelPendingNudgeCommit = useCallback(() => {
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
    nudgeStateRef.current = null;
  }, []);

  useEffect(() => () => cancelPendingNudgeCommit(), [cancelPendingNudgeCommit]);

  const flushPendingNudgeCommit = () => {
    if (!nudgeStateRef.current) return false;
    cancelPendingNudgeCommit();
    commitShapesWithImage(shapesRef.current);
    return true;
  };

  const handleNudgeSelected = (dx: number, dy: number) => {
    if (!selectedIds.length || isCropTool) return;
    const selected = new Set(selectedIds);
    const movable = shapesRef.current.filter((shape) => selected.has(shape.id) && !shape.locked);
    if (!movable.length) return;
    const key = movable.map((shape) => shape.id).join('|');
    let nudgeState = nudgeStateRef.current;
    if (!nudgeState || nudgeState.key !== key) {
      nudgeState = {
        key,
        bases: new Map(movable.map((shape) => [shape.id, shape])),
        dx: 0,
        dy: 0,
      };
    }
    nudgeState.dx += dx;
    nudgeState.dy += dy;
    nudgeStateRef.current = nudgeState;
    const { bases, dx: totalDx, dy: totalDy } = nudgeState;
    setShapes((prev) =>
      prev.map((shape) => {
        const base = bases.get(shape.id);
        return base ? moveShape(base, totalDx, totalDy) : shape;
      })
    );

    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
    }
    nudgeTimerRef.current = window.setTimeout(() => {
      nudgeTimerRef.current = null;
      if (!nudgeStateRef.current) return;
      commitShapesWithImage(shapesRef.current);
      nudgeStateRef.current = null;
    }, 500);
  };

  return { cancelPendingNudgeCommit, flushPendingNudgeCommit, handleNudgeSelected };
};

export default useNudge;
