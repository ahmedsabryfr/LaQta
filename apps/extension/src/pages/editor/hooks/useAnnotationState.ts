import { useCallback, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { AnnotationShape } from '@/types/annotation';
import { migrateHistory } from '../utils/shapeMigration';
import { isSameSelection } from '../utils/selection';

const useAnnotationState = () => {
  const [shapes, setShapesState] = useState<AnnotationShape[]>([]);
  // The selection, in the order the shapes were picked. One id behaves as the single selection did.
  const [selectedIds, setSelectedIdsState] = useState<string[]>([]);
  const [history, setHistory] = useState<AnnotationShape[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const shapesRef = useRef<AnnotationShape[]>([]);
  const historyRef = useRef<AnnotationShape[][]>([]);
  const historyIndexRef = useRef(-1);
  const selectedIdsRef = useRef<string[]>([]);

  const setSelectedIds = useCallback((update: React.SetStateAction<string[]>) => {
    const next = typeof update === 'function' ? update(selectedIdsRef.current) : update;
    if (isSameSelection(next, selectedIdsRef.current)) return;
    selectedIdsRef.current = next;
    setSelectedIdsState(next);
  }, []);

  /** The one selected shape's id; null when nothing or several shapes are selected. */
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;

  /** Single-selection setter kept for the code that picks one shape (or clears). */
  const setSelectedId = useCallback(
    (update: React.SetStateAction<string | null>) => {
      setSelectedIds((current) => {
        const currentId = current.length === 1 ? current[0] : null;
        const next = typeof update === 'function' ? update(currentId) : update;
        return next ? [next] : [];
      });
    },
    [setSelectedIds]
  );

  const selectedShape = useMemo(
    () => (selectedId ? shapes.find((shape) => shape.id === selectedId) : undefined),
    [shapes, selectedId]
  );

  /** The selected shapes in stacking order (back to front). */
  const selectedShapes = useMemo(() => {
    if (!selectedIds.length) return [];
    const ids = new Set(selectedIds);
    return shapes.filter((shape) => ids.has(shape.id));
  }, [shapes, selectedIds]);

  // Updates shapesRef synchronously so reads right after a set never see stale shapes.
  const setShapes = useCallback((update: React.SetStateAction<AnnotationShape[]>) => {
    const next = typeof update === 'function' ? update(shapesRef.current) : update;
    shapesRef.current = next;
    setShapesState(next);
  }, []);

  const syncHistoryState = useCallback(
    (nextHistory: AnnotationShape[][], nextIndex: number) => {
      historyRef.current = nextHistory;
      historyIndexRef.current = nextIndex;
      setHistory(nextHistory);
      setHistoryIndex(nextIndex);
    },
    [setHistory, setHistoryIndex]
  );

  const resetHistory = useCallback(
    (nextShapes: AnnotationShape[] = []) => {
      setSelectedId(null);
      syncHistoryState([nextShapes], 0);
      setShapes(nextShapes);
    },
    [setSelectedId, setShapes, syncHistoryState]
  );

  /**
   * Puts back a saved undo history, e.g. from an autosaved session. Shapes saved by an older
   * build are brought up to the current model first (old text styles, old highlighters).
   */
  const restoreHistory = useCallback(
    (entries: AnnotationShape[][], index: number) => {
      const nextHistory = entries.length ? migrateHistory(entries) : [[]];
      const nextIndex = Math.min(Math.max(0, Math.round(index)), nextHistory.length - 1);
      setSelectedId(null);
      syncHistoryState(nextHistory, nextIndex);
      setShapes(nextHistory[nextIndex]);
    },
    [setSelectedId, setShapes, syncHistoryState]
  );

  const commitShapes = useCallback(
    (nextShapes: AnnotationShape[]) => {
      const trimmed = historyRef.current.slice(0, historyIndexRef.current + 1);
      const nextHistory = [...trimmed, nextShapes];
      const nextIndex = nextHistory.length - 1;
      syncHistoryState(nextHistory, nextIndex);
      setShapes(nextShapes);
    },
    [setShapes, syncHistoryState]
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex >= 0 && historyIndex < history.length - 1;

  const handleUndo = () => {
    if (!canUndo) return;
    const nextIndex = historyIndexRef.current - 1;
    const nextShapes = historyRef.current[nextIndex] || [];
    syncHistoryState(historyRef.current, nextIndex);
    setShapes(nextShapes);
    setSelectedId(null);
  };

  const handleRedo = () => {
    if (!canRedo) return;
    const nextIndex = historyIndexRef.current + 1;
    const nextShapes = historyRef.current[nextIndex] || [];
    syncHistoryState(historyRef.current, nextIndex);
    setShapes(nextShapes);
    setSelectedId(null);
  };

  const getShapesWithUpdate = (
    source: AnnotationShape[],
    id: string,
    updates: Partial<AnnotationShape>
  ) =>
    source.map((shape) =>
      shape.id === id ? { ...shape, ...updates } : shape
    ) as AnnotationShape[];

  const setShapeById = (id: string, updates: Partial<AnnotationShape>) => {
    setShapes((prev) => getShapesWithUpdate(prev, id, updates));
  };

  const commitShapeById = (id: string, updates: Partial<AnnotationShape>) => {
    const nextShapes = getShapesWithUpdate(shapesRef.current, id, updates);
    commitShapes(nextShapes);
  };

  return {
    shapes,
    setShapes,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    selectedIdsRef,
    selectedShape,
    selectedShapes,
    shapesRef,
    history,
    historyIndex,
    canUndo,
    canRedo,
    resetHistory,
    restoreHistory,
    commitShapes,
    handleUndo,
    handleRedo,
    setShapeById,
    commitShapeById,
  };
};

export default useAnnotationState;
