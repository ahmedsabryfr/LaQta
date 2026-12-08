// Assembles every pointer-driven stage interaction: sampling, temporary select, panning, snapping,
// inline text editing, drawing, transforms, and the canvas mouse routing between them.
import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react';
import type Konva from 'konva';
import type { AnnotationShape } from '@/types/annotation';
import type useToolState from './useToolState';
import useCanvasPointerHandlers from './useCanvasPointerHandlers';
import useDrawingHandlers from './useDrawingHandlers';
import useImageColorSampler from './useImageColorSampler';
import usePanning from './usePanning';
import useSnappingGuides from './useSnappingGuides';
import useTemporarySelect from './useTemporarySelect';
import useTextEditing from './useTextEditing';
import useTransformHandlers from './useTransformHandlers';
import useMarqueeSelection from './useMarqueeSelection';
import type { Bounds } from '../utils/shapeBounds';

interface UseStageInteractionsParams {
  toolState: ReturnType<typeof useToolState>;
  containerRef: RefObject<HTMLDivElement | null>;
  stageRef: MutableRefObject<Konva.Stage | null>;
  workingImage: HTMLImageElement | null;
  imageWidth: number;
  imageHeight: number;
  displayScale: number;
  stageWidth: number;
  stageHeight: number;
  resolutionScale: number;
  isCropTool: boolean;
  editingTextShapeId: string | null;
  /** The text shape open in the inline editor, if any. */
  editingTextShape?: AnnotationShape;
  setEditingTextShapeId: Dispatch<SetStateAction<string | null>>;
  calloutNumberOverride: number | null;
  onCalloutPlaced: () => void;
  setShapes: Dispatch<SetStateAction<AnnotationShape[]>>;
  commitShapes: (shapes: AnnotationShape[]) => void;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  selectedIdsRef: RefObject<string[]>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  /** Image-space bounds of a shape, for the marquee. */
  getBounds: (shape: AnnotationShape) => Bounds | null;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  setShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
  commitShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
}

const useStageInteractions = ({
  toolState,
  containerRef,
  stageRef,
  workingImage,
  imageWidth,
  imageHeight,
  displayScale,
  stageWidth,
  stageHeight,
  resolutionScale,
  isCropTool,
  editingTextShapeId,
  editingTextShape,
  setEditingTextShapeId,
  calloutNumberOverride,
  onCalloutPlaced,
  setShapes,
  commitShapes,
  setSelectedId,
  selectedIdsRef,
  setSelectedIds,
  getBounds,
  shapesRef,
  setShapeById,
  commitShapeById,
}: UseStageInteractionsParams) => {
  const isDrawingRef = useRef(false);
  const { tool, handleColorChange } = toolState;

  const {
    mode: samplerMode,
    preview: samplerPreview,
    startSampling,
    cancelSampling,
    handleSamplerPointerMove,
    handleSamplerClick,
  } = useImageColorSampler({
    image: workingImage,
    imageWidth,
    imageHeight,
    displayScale,
  });

  const isSampling = samplerMode === 'sampling';

  const {
    effectiveTool,
    markTemporarySelectInteractionStart,
    finishTemporarySelectInteraction,
    resetTemporarySelect,
  } = useTemporarySelect({ tool, isCropTool, editingTextShapeId, isSampling, isDrawingRef });

  const {
    isPanning,
    isPanDragging,
    handlePanMouseDown: rawHandlePanMouseDown,
  } = usePanning({ containerRef });

  const handlePanMouseDown = useCallback(
    (event: React.MouseEvent) => {
      if (isSampling) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      rawHandlePanMouseDown(event);
    },
    [isSampling, rawHandlePanMouseDown]
  );
  const { snapGuides, setSnapGuides, applySnapping } = useSnappingGuides({
    stageRef,
    stageWidth,
    stageHeight,
  });

  const { handleTextDoubleClick, startInlineTextEdit, finishActiveTextEdit } = useTextEditing({
    stageRef,
    shapesRef,
    setShapes,
    commitShapes,
    commitShapeById,
    setShapeById,
    setSelectedId,
    displayScale,
    imageWidth,
    editingShape: editingTextShape,
    setEditingTextShapeId,
  });

  const { marqueeRect, startMarquee } = useMarqueeSelection({
    shapesRef,
    selectedIdsRef,
    setSelectedIds,
    displayScale,
    getBounds,
  });

  const {
    isDrawing,
    isDrawingGestureClick,
    handleStageMouseDown,
    handleStageMouseMove,
    handleStageMouseUp,
  } = useDrawingHandlers({
    toolStyles: toolState.toolStyles,
    image: workingImage,
    tool: effectiveTool,
    resolutionScale,
    calloutNumberOverride,
    onCalloutPlaced,
    setShapes,
    commitShapes,
    setSelectedId,
    shapesRef,
    displayScale,
    isPanning,
    startInlineTextEdit,
    finishActiveTextEdit,
    onEmptySelectPress: startMarquee,
  });

  useEffect(() => {
    isDrawingRef.current = isDrawing;
  }, [isDrawing]);

  // Picking a drawing tool lets go of the selection. A shape left selected keeps its drag and
  // resize handles live, so the new tool's first press near it would move that shape instead of
  // drawing. Holding the select modifier does not change `tool`, so it keeps the selection.
  useEffect(() => {
    if (tool !== 'select') setSelectedId(null);
  }, [tool, setSelectedId]);

  const transformHandlers = useTransformHandlers({
    displayScale,
    commitShapeById,
    setShapeById,
    setSnapGuides,
  });

  const { handleCanvasMouseDown, handleCanvasMouseMove, handleCanvasMouseUp } =
    useCanvasPointerHandlers({
      tool: effectiveTool,
      isSampling,
      handleSamplerClick,
      handleSamplerPointerMove,
      handleColorChange,
      handleStageMouseDown,
      handleStageMouseMove,
      handleStageMouseUp,
      markTemporarySelectInteractionStart,
      finishTemporarySelectInteraction,
    });

  return {
    effectiveTool,
    resetTemporarySelect,
    isSampling,
    samplerPreview,
    startSampling,
    cancelSampling,
    isPanning,
    isPanDragging,
    handlePanMouseDown,
    snapGuides,
    applySnapping,
    marqueeRect,
    handleTextDoubleClick,
    isDrawing,
    isDrawingGestureClick,
    handleCanvasMouseDown,
    handleCanvasMouseMove,
    handleCanvasMouseUp,
    ...transformHandlers,
  };
};

export default useStageInteractions;
