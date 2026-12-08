// Undo/redo that first commits any pending arrow-key nudge, so undo reverts exactly that nudge.
import { useEffect, useRef } from 'react';

interface UseHistoryActionsParams {
  historyIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  handleUndo: () => void;
  handleRedo: () => void;
  flushPendingNudgeCommit: () => boolean;
}

export interface UseHistoryActionsReturn {
  handleUndoWithImage: () => void;
  handleRedoWithImage: () => void;
}

const useHistoryActions = ({
  historyIndex,
  canUndo,
  canRedo,
  handleUndo,
  handleRedo,
  flushPendingNudgeCommit,
}: UseHistoryActionsParams): UseHistoryActionsReturn => {
  // A nudge is applied live and committed to history on a timer. Undo/redo must
  // commit it first so undo reverts exactly that nudge.
  const undoAfterNudgeFlushRef = useRef(false);

  useEffect(() => {
    if (!undoAfterNudgeFlushRef.current) return;
    undoAfterNudgeFlushRef.current = false;
    // Runs after the flushed commit rendered, so history state is current.
    handleUndo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyIndex]);

  const handleUndoWithImage = () => {
    if (flushPendingNudgeCommit()) {
      undoAfterNudgeFlushRef.current = true;
      return;
    }
    if (!canUndo) return;
    handleUndo();
  };

  const handleRedoWithImage = () => {
    // Committing the nudge truncates redo history, so there is nothing to redo.
    if (flushPendingNudgeCommit()) return;
    if (!canRedo) return;
    handleRedo();
  };

  return { handleUndoWithImage, handleRedoWithImage };
};

export default useHistoryActions;
