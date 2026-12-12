// Props shared by every per-shape renderer on the annotation stage.
import type Konva from 'konva';
import type { AnnotationTool, TextShape } from '@/types/annotation';
import type useTransformHandlers from '../../hooks/useTransformHandlers';

type TransformHandlers = ReturnType<typeof useTransformHandlers>;

/** Stage-wide state and callbacks every shape renderer may use. */
export interface ShapeRenderContext {
  displayScale: number;
  /** The working image's width in image pixels; text wraps at the image's right edge. */
  imageWidth: number;
  tool: AnnotationTool;
  /** Several shapes are selected: they move together and show no per-shape handles. */
  isMultiSelection?: boolean;
  isExporting: boolean;
  editingTextShapeId: string | null;
  setCursor: (cursor: string) => void;
  onSelectShape: (id: string) => void;
  onShapeDragMove: (node: Konva.Node) => void;
  onShapeDragEnd: TransformHandlers['handleDragEnd'];
  onShapeTransformEnd: TransformHandlers['handleTransformEnd'];
  onTextDoubleClick: (shape: TextShape) => void;
  onArrowHandleDragMove: TransformHandlers['handleArrowHandleDragMove'];
  onArrowHandleDragEnd: TransformHandlers['handleArrowHandleDragEnd'];
  onArrowControlPointDragMove: TransformHandlers['handleArrowControlPointDragMove'];
  onArrowControlPointDragEnd: TransformHandlers['handleArrowControlPointDragEnd'];
  onPenDragEnd: TransformHandlers['handlePenDragEnd'];
  onSpotlightLiveMove?: (id: string, x: number, y: number) => void;
  /** Drags a magnifier's source ring: live while moving, one commit when `commit` is true. */
  onMagnifySourceDrag?: TransformHandlers['handleMagnifySourceDrag'];
}

export interface ShapeRendererProps<TShape> extends ShapeRenderContext {
  shape: TShape;
  isSelected: boolean;
}
