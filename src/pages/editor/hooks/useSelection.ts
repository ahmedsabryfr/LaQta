// Selection actions (delete, duplicate, reorder, group, align, select all) and the Konva
// transformer attachment for a single selected shape. Each action is one history commit.
import { useEffect } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type Konva from 'konva';
import type { AnnotationShape, AnnotationTool, ImageSnapshot } from '@/types/annotation';
import { makeId } from '../utils/editorMath';
import {
  groupShapes,
  isSameOrder,
  reorderSelection,
  ungroupShapes,
  type ReorderMode,
} from '../utils/layerOrder';
import {
  expandSelectionByGroup,
  getSelectAllIds,
  isCanvasSelectable,
  duplicateShapes,
  removeShapes,
  toggleSelection,
} from '../utils/selection';
import {
  applyShapeOffsets,
  computeAlignOffsets,
  computeDistributeOffsets,
  getAlignUnits,
  MIN_ALIGN_UNITS,
  MIN_DISTRIBUTE_UNITS,
  type AlignMode,
  type DistributeAxis,
} from '../utils/alignment';
import type { Bounds } from '../utils/shapeBounds';

interface UseSelectionParams {
  selectedId: string | null;
  selectedIds: string[];
  selectedShape: AnnotationShape | undefined;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  /** The current shapes, for what the selection allows (group, align); actions read shapesRef. */
  shapes: AnnotationShape[];
  shapesRef: MutableRefObject<AnnotationShape[]>;
  isCropTool: boolean;
  isSampling: boolean;
  effectiveTool: AnnotationTool;
  editingTextShapeId: string | null;
  stageRef: MutableRefObject<Konva.Stage | null>;
  transformerRef: MutableRefObject<Konva.Transformer | null>;
  cancelPendingNudgeCommit: () => void;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
  /** Image-space bounds of a shape, with text measured as drawn. */
  getBounds: (shape: AnnotationShape) => Bounds | null;
}

export type { ReorderMode };

export interface UseSelectionReturn {
  handleDeleteSelected: () => void;
  handleDuplicateSelected: () => void;
  handleReorderSelected: (mode: ReorderMode) => void;
  handleGroupSelected: () => void;
  handleUngroupSelected: () => void;
  handleAlignSelected: (mode: AlignMode) => void;
  handleDistributeSelected: (axis: DistributeAxis) => void;
  handleSelectAll: () => void;
  /** A click on a shape on the canvas: picks its whole group; Shift adds or removes it. */
  selectFromCanvas: (id: string, additive: boolean) => void;
  canGroup: boolean;
  canUngroup: boolean;
  canAlign: boolean;
  canDistribute: boolean;
}

const useSelection = ({
  selectedId,
  selectedIds,
  selectedShape,
  setSelectedId,
  setSelectedIds,
  shapes: currentShapes,
  shapesRef,
  isCropTool,
  isSampling,
  effectiveTool,
  editingTextShapeId,
  stageRef,
  transformerRef,
  cancelPendingNudgeCommit,
  commitShapesWithImage,
  getBounds,
}: UseSelectionParams): UseSelectionReturn => {
  const hasSelection = selectedIds.length > 0;

  const handleDeleteSelected = () => {
    if (!hasSelection) return;
    cancelPendingNudgeCommit();
    // A step takes its labels with it.
    commitShapesWithImage(removeShapes(shapesRef.current, selectedIds));
    setSelectedId(null);
  };

  const handleDuplicateSelected = () => {
    if (!hasSelection || isCropTool) return;
    cancelPendingNudgeCommit();
    const result = duplicateShapes(shapesRef.current, selectedIds, makeId);
    if (!result.ids.length) return;
    commitShapesWithImage(result.shapes);
    setSelectedIds(result.ids);
  };

  const handleReorderSelected = (mode: ReorderMode) => {
    if (!hasSelection || isCropTool) return;
    cancelPendingNudgeCommit();
    const shapes = shapesRef.current;
    const nextShapes = reorderSelection(shapes, selectedIds, mode);
    if (nextShapes === shapes || isSameOrder(nextShapes, shapes)) return;
    commitShapesWithImage(nextShapes);
  };

  const selectedGroupIds = new Set(
    currentShapes
      .filter((shape) => selectedIds.includes(shape.id) && shape.groupId)
      .map((shape) => shape.groupId)
  );
  const isOneWholeGroup =
    selectedGroupIds.size === 1 &&
    currentShapes.every((shape) =>
      shape.groupId && selectedGroupIds.has(shape.groupId)
        ? selectedIds.includes(shape.id)
        : !selectedIds.includes(shape.id)
    );
  const canGroup = !isCropTool && selectedIds.length >= 2 && !isOneWholeGroup;
  const canUngroup = !isCropTool && selectedGroupIds.size > 0;

  const handleGroupSelected = () => {
    if (!canGroup) return;
    cancelPendingNudgeCommit();
    const shapes = shapesRef.current;
    const nextShapes = groupShapes(shapes, selectedIds, makeId());
    if (nextShapes === shapes) return;
    commitShapesWithImage(nextShapes);
  };

  const handleUngroupSelected = () => {
    if (!canUngroup) return;
    cancelPendingNudgeCommit();
    const shapes = shapesRef.current;
    const nextShapes = ungroupShapes(shapes, selectedIds);
    if (nextShapes === shapes) return;
    commitShapesWithImage(nextShapes);
  };

  const unitCount = hasSelection ? getAlignUnits(currentShapes, selectedIds, getBounds).length : 0;
  const canAlign = !isCropTool && unitCount >= MIN_ALIGN_UNITS;
  const canDistribute = !isCropTool && unitCount >= MIN_DISTRIBUTE_UNITS;

  const commitOffsets = (offsets: ReturnType<typeof computeAlignOffsets>) => {
    const shapes = shapesRef.current;
    const nextShapes = applyShapeOffsets(shapes, offsets);
    if (nextShapes === shapes) return;
    commitShapesWithImage(nextShapes);
  };

  const handleAlignSelected = (mode: AlignMode) => {
    if (isCropTool) return;
    cancelPendingNudgeCommit();
    const units = getAlignUnits(shapesRef.current, selectedIds, getBounds);
    commitOffsets(computeAlignOffsets(units, mode));
  };

  const handleDistributeSelected = (axis: DistributeAxis) => {
    if (isCropTool) return;
    cancelPendingNudgeCommit();
    const units = getAlignUnits(shapesRef.current, selectedIds, getBounds);
    commitOffsets(computeDistributeOffsets(units, axis));
  };

  const handleSelectAll = () => {
    if (isCropTool) return;
    setSelectedIds(getSelectAllIds(shapesRef.current));
  };

  const selectFromCanvas = (id: string, additive: boolean) => {
    const shapes = shapesRef.current;
    const selectable = new Set(shapes.filter(isCanvasSelectable).map((shape) => shape.id));
    const ids = expandSelectionByGroup(shapes, [id]).filter((memberId) => selectable.has(memberId));
    if (!ids.length) return;
    setSelectedIds((current) => (additive ? toggleSelection(current, ids) : ids));
  };

  useEffect(() => {
    const transformer = transformerRef.current;
    const stage = stageRef.current;
    if (!transformer || !stage) return;

    if (editingTextShapeId) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }

    if (effectiveTool !== 'select' || isSampling) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }

    // Only a single, unlocked selection gets handles; several shapes show a selection box.
    const isFreehandHighlighter =
      selectedShape?.type === 'highlighter' && selectedShape.mode === 'freehand';
    const transformableTypes = [
      'rect',
      'circle',
      'text',
      'blur',
      'highlighter',
      'cover',
      'spotlight',
      'magnify',
    ];
    if (
      !selectedShape ||
      selectedShape.locked ||
      selectedShape.hidden ||
      isFreehandHighlighter ||
      !transformableTypes.includes(selectedShape.type)
    ) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }

    const node = stage.findOne(`#${selectedId}`);
    if (node) {
      transformer.nodes([node]);
      transformer.getLayer()?.batchDraw();
    }
  }, [
    selectedId,
    selectedShape,
    effectiveTool,
    editingTextShapeId,
    isSampling,
    stageRef,
    transformerRef,
  ]);

  return {
    handleDeleteSelected,
    handleDuplicateSelected,
    handleReorderSelected,
    handleGroupSelected,
    handleUngroupSelected,
    handleAlignSelected,
    handleDistributeSelected,
    handleSelectAll,
    selectFromCanvas,
    canGroup,
    canUngroup,
    canAlign,
    canDistribute,
  };
};

export default useSelection;
