// Konva Stage shell: lays out the image, spotlight dim, per-shape renderers, guides, crop overlay and transformer.
import type { MutableRefObject } from 'react';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Group, Image as KonvaImage, Layer, Stage } from 'react-konva';
import type { AnnotationShape, CropRect, SnapGuide } from '@/types/annotation';
import type { ShapeRenderContext } from './stage/shapes/types';
import CropOverlay from './stage/CropOverlay';
import SelectionTransformer from './stage/SelectionTransformer';
import SnapGuideLines from './stage/SnapGuideLines';
import { renderShape } from './stage/shapeRenderers';
import { getStagePaintOrder } from './stage/stageLayers';
import SpotlightDimOverlay from './stage/shapes/SpotlightDimOverlay';
import HighlightOverlay from './stage/shapes/HighlightOverlay';
import MagnifyCapture from './stage/shapes/MagnifyCapture';
import StepConnectors from './stage/shapes/StepConnectors';
import SelectionOverlay from './stage/SelectionOverlay';
import type { Bounds } from './utils/shapeBounds';
import { ANNOTATION_LAYER_NAME } from './utils/exportRender';

type StageMouseHandler = (event: KonvaEventObject<MouseEvent>) => void;
type StageDragHandler = (event: KonvaEventObject<DragEvent>) => void;

export interface EditorStageProps extends Omit<ShapeRenderContext, 'imageWidth'> {
  stageRef: MutableRefObject<Konva.Stage | null>;
  transformerRef: MutableRefObject<Konva.Transformer | null>;
  image: HTMLImageElement;
  imageSize: { width: number; height: number };
  stageWidth: number;
  stageHeight: number;
  shapes: AnnotationShape[];
  selectedIds: string[];
  /** The marquee being dragged, in stage pixels. */
  marqueeRect?: Bounds | null;
  /** The dashed box around a multi-selection, in stage pixels. */
  selectionBox?: Bounds | null;
  isCropTool: boolean;
  cropDraft: CropRect | null;
  stageCursor: string;
  snapGuides: SnapGuide[];
  canRotate: boolean;
  keepRatio: boolean;
  enabledAnchors: string[];
  onStageMouseDown: StageMouseHandler;
  onStageMouseMove: StageMouseHandler;
  onStageMouseUp: StageMouseHandler;
  onStageMouseLeave: () => void;
  /** Shape drags bubble to the stage; a multi-selection drag moves the others from here. */
  onStageDragStart?: StageDragHandler;
  onStageDragMove?: StageDragHandler;
  onStageDragEnd?: StageDragHandler;
}

const EditorStage = ({
  stageRef,
  transformerRef,
  image,
  imageSize,
  displayScale,
  stageWidth,
  stageHeight,
  shapes,
  selectedIds,
  marqueeRect = null,
  selectionBox = null,
  editingTextShapeId,
  tool,
  isCropTool,
  cropDraft,
  setCursor,
  stageCursor,
  snapGuides,
  canRotate,
  keepRatio,
  enabledAnchors,
  isExporting,
  onSelectShape,
  onStageMouseDown,
  onStageMouseMove,
  onStageMouseUp,
  onStageMouseLeave,
  onStageDragStart,
  onStageDragMove,
  onStageDragEnd,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
  onTextDoubleClick,
  onArrowHandleDragMove,
  onArrowHandleDragEnd,
  onArrowControlPointDragMove,
  onArrowControlPointDragEnd,
  onPenDragEnd,
  onSpotlightLiveMove,
  onMagnifySourceDrag,
}: EditorStageProps) => {
  const selected = new Set(selectedIds);
  const shapeContext = {
    displayScale,
    isMultiSelection: selectedIds.length > 1,
    imageWidth: imageSize.width,
    tool,
    isExporting,
    editingTextShapeId,
    setCursor,
    onSelectShape,
    onShapeDragMove,
    onShapeDragEnd,
    onShapeTransformEnd,
    onTextDoubleClick,
    onArrowHandleDragMove,
    onArrowHandleDragEnd,
    onArrowControlPointDragMove,
    onArrowControlPointDragEnd,
    onPenDragEnd,
    onSpotlightLiveMove,
    onMagnifySourceDrag,
  };

  const { highlights, redactions, spotlights, annotations } = getStagePaintOrder(shapes);
  const magnifiers = annotations.filter((shape) => shape.type === 'magnify');
  // A locked shape is drawn as usual but takes no pointer events: it cannot be clicked, dragged
  // or picked on the canvas, only from the Layers panel.
  const renderShapes = (list: AnnotationShape[]) =>
    list.map((shape) => {
      const element = renderShape(shape, selected.has(shape.id), image, shapeContext);
      if (!shape.locked) return element;
      return (
        <Group key={shape.id} listening={false}>
          {element}
        </Group>
      );
    });

  return (
    <Stage
      ref={stageRef}
      width={stageWidth}
      height={stageHeight}
      onMouseDown={onStageMouseDown}
      onMouseMove={onStageMouseMove}
      onMouseUp={onStageMouseUp}
      onMouseLeave={onStageMouseLeave}
      onDragStart={onStageDragStart}
      onDragMove={onStageDragMove}
      onDragEnd={onStageDragEnd}
      style={{ cursor: stageCursor }}
    >
      <Layer>
        <KonvaImage
          image={image}
          width={imageSize.width * displayScale}
          height={imageSize.height * displayScale}
          listening={false}
        />
      </Layer>
      {/* Export copies the image itself and renders only this layer, so it must hold every annotation. */}
      <Layer name={ANNOTATION_LAYER_NAME}>
        {/* First on the layer: it blends the markers into a copy of the image (see the file). */}
        <HighlightOverlay
          highlights={highlights}
          image={image}
          displayScale={displayScale}
          imageWidth={imageSize.width}
          imageHeight={imageSize.height}
        />
        {renderShapes(highlights)}
        {/* Redactions are part of the image: the spotlight dim covers them too. */}
        {renderShapes(redactions)}
        {/* Copies the image-level pixels (highlights, redactions) under each loupe's source. */}
        <MagnifyCapture magnifiers={magnifiers} displayScale={displayScale} />
        <SpotlightDimOverlay
          spotlights={spotlights}
          image={image}
          displayScale={displayScale}
          imageWidth={imageSize.width}
          imageHeight={imageSize.height}
          stageWidth={stageWidth}
          stageHeight={stageHeight}
        />
        <StepConnectors shapes={annotations} displayScale={displayScale} />
        {renderShapes(annotations)}
        <SnapGuideLines snapGuides={snapGuides} stageWidth={stageWidth} stageHeight={stageHeight} />
        {isCropTool && cropDraft && (
          <CropOverlay
            cropDraft={cropDraft}
            displayScale={displayScale}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
          />
        )}
        {!isCropTool && (
          <SelectionTransformer
            transformerRef={transformerRef}
            canRotate={canRotate}
            keepRatio={keepRatio}
            enabledAnchors={enabledAnchors}
          />
        )}
      </Layer>
      <SelectionOverlay marqueeRect={marqueeRect} selectionBox={selectionBox} />
    </Stage>
  );
};

export default EditorStage;
