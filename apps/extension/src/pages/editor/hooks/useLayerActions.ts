// What the Layers panel changes: visibility, locking, names and order. Each is one history commit.
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AnnotationShape, ImageSnapshot } from '@/types/annotation';
import { moveLayers, type DropPlacement } from '../utils/layerOrder';
import { renameGroup, renameLayer, toggleLayerFlag, type LayerFlag } from '../utils/layers';

interface UseLayerActionsParams {
  shapesRef: MutableRefObject<AnnotationShape[]>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  cancelPendingNudgeCommit: () => void;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
}

export interface UseLayerActionsReturn {
  toggleFlag: (ids: string[], flag: LayerFlag) => void;
  renameShape: (id: string, name: string) => void;
  renameGroup: (groupId: string, name: string) => void;
  /** Drops layers above or below others in the same section; false when the drop is refused. */
  moveLayers: (movingIds: string[], targetIds: string[], placement: DropPlacement) => boolean;
}

const useLayerActions = ({
  shapesRef,
  setSelectedIds,
  cancelPendingNudgeCommit,
  commitShapesWithImage,
}: UseLayerActionsParams): UseLayerActionsReturn => {
  const commit = (next: AnnotationShape[] | null) => {
    if (!next || next === shapesRef.current) return false;
    cancelPendingNudgeCommit();
    commitShapesWithImage(next);
    return true;
  };

  const toggleFlag = (ids: string[], flag: LayerFlag) => {
    const next = toggleLayerFlag(shapesRef.current, ids, flag);
    if (!commit(next) || flag !== 'hidden') return;
    // A hidden shape cannot stay selected: it has no outline or handles to show.
    const hidden = new Set(next.filter((shape) => shape.hidden).map((shape) => shape.id));
    setSelectedIds((current) => current.filter((id) => !hidden.has(id)));
  };

  return {
    toggleFlag,
    renameShape: (id, name) => void commit(renameLayer(shapesRef.current, id, name)),
    renameGroup: (groupId, name) => void commit(renameGroup(shapesRef.current, groupId, name)),
    moveLayers: (movingIds, targetIds, placement) =>
      commit(moveLayers(shapesRef.current, movingIds, targetIds, placement)),
  };
};

export default useLayerActions;
