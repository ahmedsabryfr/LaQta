// Dragging one shape of a multi-selection moves every selected, unlocked shape with it. Konva
// drags only the pressed node; the others follow through state on each move, and the drop is
// one history commit. A single selection keeps the shapes' own drag handling.
import { useCallback, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { AnnotationShape, ImageSnapshot } from '@/types/annotation';
import { moveShape, translateShape } from '../utils/editorMath';

interface UseMultiDragParams {
  selectedIds: string[];
  shapesRef: MutableRefObject<AnnotationShape[]>;
  setShapes: Dispatch<SetStateAction<AnnotationShape[]>>;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
  cancelPendingNudgeCommit: () => void;
  displayScale: number;
}

interface DragSession {
  draggedId: string;
  start: { x: number; y: number };
  bases: Map<string, AnnotationShape>;
}

type StageDragEvent = KonvaEventObject<DragEvent>;

/** Shapes stored as points move by offsetting their node while dragged, then reset it to 0. */
const isPointsShape = (shape: AnnotationShape) =>
  'points' in shape && Array.isArray(shape.points) && shape.points.length > 0;

export interface UseMultiDragReturn {
  /** True from the start of a multi-selection drag until its drop. */
  isMultiDragging: boolean;
  /** Read during a node's own drag handlers, which run before the stage's. */
  isMultiDragActive: () => boolean;
  handleStageDragStart: (event: StageDragEvent) => void;
  handleStageDragMove: (event: StageDragEvent) => void;
  handleStageDragEnd: (event: StageDragEvent) => void;
}

const useMultiDrag = ({
  selectedIds,
  shapesRef,
  setShapes,
  commitShapesWithImage,
  cancelPendingNudgeCommit,
  displayScale,
}: UseMultiDragParams): UseMultiDragReturn => {
  const sessionRef = useRef<DragSession | null>(null);
  const [isMultiDragging, setIsMultiDragging] = useState(false);

  const isMultiDragActive = useCallback(() => sessionRef.current !== null, []);

  // A node's dragstart reaches the stage before the node's own dragmove, so the session is
  // ready by the time the shape asks whether to snap.
  const handleStageDragStart = (event: StageDragEvent) => {
    if (selectedIds.length < 2) return;
    const node = event.target;
    const draggedId = node.id();
    if (!draggedId || !selectedIds.includes(draggedId)) return;
    const selected = new Set(selectedIds);
    const movable = shapesRef.current.filter(
      (shape) => selected.has(shape.id) && !shape.locked && !shape.hidden
    );
    if (!movable.some((shape) => shape.id === draggedId)) return;
    cancelPendingNudgeCommit();
    sessionRef.current = {
      draggedId,
      start: node.position(),
      bases: new Map(movable.map((shape) => [shape.id, shape])),
    };
    setIsMultiDragging(true);
  };

  const getDelta = (session: DragSession, event: StageDragEvent) => {
    const position = event.target.position();
    return {
      dx: (position.x - session.start.x) / displayScale,
      dy: (position.y - session.start.y) / displayScale,
    };
  };

  const handleStageDragMove = (event: StageDragEvent) => {
    const session = sessionRef.current;
    if (!session || event.target.id() !== session.draggedId) return;
    const { dx, dy } = getDelta(session, event);
    setShapes((prev) =>
      prev.map((shape) => {
        const base = session.bases.get(shape.id);
        if (!base) return shape;
        // The dragged node already sits where Konva put it; a points shape must not move twice.
        if (shape.id === session.draggedId && isPointsShape(base)) return shape;
        return translateShape(base, dx, dy) as AnnotationShape;
      })
    );
  };

  const handleStageDragEnd = (event: StageDragEvent) => {
    const session = sessionRef.current;
    if (!session || event.target.id() !== session.draggedId) return;
    sessionRef.current = null;
    setIsMultiDragging(false);
    const { dx, dy } = getDelta(session, event);
    const dragged = session.bases.get(session.draggedId);
    if (dragged && isPointsShape(dragged)) event.target.position({ x: 0, y: 0 });

    const next = shapesRef.current.map((shape) => {
      const base = session.bases.get(shape.id);
      return base ? moveShape(base, dx, dy) : shape;
    });
    if (!dx && !dy) {
      // A press without a move: put back exactly what was there, with no history entry.
      setShapes(shapesRef.current.map((shape) => session.bases.get(shape.id) ?? shape));
      return;
    }
    commitShapesWithImage(next);
  };

  return {
    isMultiDragging,
    isMultiDragActive,
    handleStageDragStart,
    handleStageDragMove,
    handleStageDragEnd,
  };
};

export default useMultiDrag;
