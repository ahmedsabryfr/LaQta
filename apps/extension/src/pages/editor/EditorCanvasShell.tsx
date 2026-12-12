import { useEffect, useRef } from 'react';
import type { MutableRefObject, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import type Konva from 'konva';
import type { AnnotationShape } from '@/types/annotation';
import EditorStage from './EditorStage';
import type { EditorStageProps } from './EditorStage';
import {
  CANVAS_PADDING,
  NO_STAGE_INSETS,
  getContentSize,
  getStageOffset,
  type StageInsets,
} from './utils/zoomMath';

type ForwardedStageProps = Omit<
  EditorStageProps,
  | 'stageRef'
  | 'transformerRef'
  | 'image'
  | 'canRotate'
  | 'keepRatio'
  | 'enabledAnchors'
  | 'onStageMouseLeave'
>;

interface EditorCanvasShellProps extends ForwardedStageProps {
  containerRef: MutableRefObject<HTMLDivElement | null>;
  stageRef: MutableRefObject<Konva.Stage | null>;
  transformerRef: MutableRefObject<Konva.Transformer | null>;
  image: HTMLImageElement | null;
  viewportWidth?: number;
  viewportHeight?: number;
  selectedShape?: AnnotationShape;
  /** Ctrl/Cmd + wheel zooms around the pointer. */
  onWheelZoom: (clientX: number, clientY: number, deltaY: number) => void;
  onPanMouseDown: (event: ReactMouseEvent) => void;
  /** Space kept around the stage, for the Export panel's frame preview. */
  stageInsets?: StageInsets;
  /** Drawn over the stage, given where the stage sits (the Export panel's preview). */
  renderOverlay?: (stage: {
    left: number;
    top: number;
    width: number;
    height: number;
  }) => ReactNode;
}

const EditorCanvasShell = ({
  containerRef,
  image,
  imageSize,
  stageWidth,
  stageHeight,
  viewportWidth,
  viewportHeight,
  displayScale,
  stageCursor,
  stageRef,
  transformerRef,
  shapes,
  selectedIds,
  marqueeRect,
  selectionBox,
  editingTextShapeId,
  selectedShape,
  tool,
  isCropTool,
  cropDraft,
  setCursor,
  snapGuides,
  onWheelZoom,
  isExporting,
  onStageMouseDown,
  onStageMouseMove,
  onStageMouseUp,
  onStageDragStart,
  onStageDragMove,
  onStageDragEnd,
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
  onPanMouseDown,
  stageInsets = NO_STAGE_INSETS,
  renderOverlay,
}: EditorCanvasShellProps) => {
  // Determine enabled anchors based on selected shape type
  // Text: horizontal-only resize (Excalidraw-style - width changes wrap, not font size)
  // Circle: corner anchors only (keep ratio)
  // Others: all corner anchors
  const getEnabledAnchors = () => {
    if (!selectedShape) return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

    if (selectedShape.type === 'text') {
      // Horizontal-only anchors for text (resize changes wrap width, not font size)
      return ['middle-left', 'middle-right'];
    }

    if (selectedShape.type === 'circle') {
      // Corner anchors for circle (keep ratio)
      return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    }

    if (selectedShape.type === 'cover') {
      return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    }

    // Default: all corner anchors
    return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  };
  // Ctrl/Cmd + wheel zooms the canvas, not the page. React's wheel listener is passive and cannot
  // cancel the browser zoom, so listen natively.
  const onWheelZoomRef = useRef(onWheelZoom);
  onWheelZoomRef.current = onWheelZoom;
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      onWheelZoomRef.current(event.clientX, event.clientY, event.deltaY);
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [containerRef]);

  const liveViewportWidth = containerRef.current?.clientWidth;
  const liveViewportHeight = containerRef.current?.clientHeight;
  const resolvedViewportWidth = Math.max(0, liveViewportWidth ?? viewportWidth ?? 0);
  const resolvedViewportHeight = Math.max(0, liveViewportHeight ?? viewportHeight ?? 0);
  // The stage sits on whole CSS pixels so 1:1 maps image pixels straight onto device pixels.
  const shellWidth = getContentSize(
    stageWidth,
    resolvedViewportWidth,
    CANVAS_PADDING,
    stageInsets.left + stageInsets.right
  );
  const shellHeight = getContentSize(
    stageHeight,
    resolvedViewportHeight,
    CANVAS_PADDING,
    stageInsets.top + stageInsets.bottom
  );
  const stageLeft = getStageOffset(
    stageWidth,
    resolvedViewportWidth,
    CANVAS_PADDING,
    stageInsets.left,
    stageInsets.right
  );
  const stageTop = getStageOffset(
    stageHeight,
    resolvedViewportHeight,
    CANVAS_PADDING,
    stageInsets.top,
    stageInsets.bottom
  );

  return (
    <div
      ref={containerRef}
      className="relative min-h-0 flex-1 overflow-auto bg-slate-200 bg-[radial-gradient(circle,rgba(255,255,255,0.6)_1px,transparent_1px)] bg-size-[12px_12px] dark:bg-slate-950 dark:bg-[radial-gradient(circle,rgba(148,163,184,0.14)_1px,transparent_1px)]"
      onMouseDown={onPanMouseDown}
    >
      {image && (
        <div className="relative" style={{ width: shellWidth, height: shellHeight }}>
          <div
            className="absolute"
            style={{
              left: stageLeft,
              top: stageTop,
              width: stageWidth,
              height: stageHeight,
            }}
          >
            <EditorStage
              stageRef={stageRef}
              transformerRef={transformerRef}
              image={image}
              imageSize={imageSize}
              displayScale={displayScale}
              stageWidth={stageWidth}
              stageHeight={stageHeight}
              shapes={shapes}
              selectedIds={selectedIds}
              marqueeRect={marqueeRect}
              selectionBox={selectionBox}
              editingTextShapeId={editingTextShapeId}
              tool={tool}
              isCropTool={isCropTool}
              cropDraft={cropDraft}
              setCursor={setCursor}
              stageCursor={stageCursor}
              snapGuides={snapGuides}
              canRotate={selectedShape?.type === 'text'}
              keepRatio={
                // A circle stays round; an ellipse resizes freely; a loupe stays square.
                (selectedShape?.type === 'circle' && selectedShape.radiusY === undefined) ||
                selectedShape?.type === 'magnify'
              }
              enabledAnchors={getEnabledAnchors()}
              isExporting={isExporting}
              onSelectShape={onSelectShape}
              onStageMouseDown={onStageMouseDown}
              onStageMouseMove={onStageMouseMove}
              onStageMouseUp={onStageMouseUp}
              onStageMouseLeave={() => setCursor('default')}
              onStageDragStart={onStageDragStart}
              onStageDragMove={onStageDragMove}
              onStageDragEnd={onStageDragEnd}
              onShapeDragMove={onShapeDragMove}
              onShapeDragEnd={onShapeDragEnd}
              onShapeTransformEnd={onShapeTransformEnd}
              onTextDoubleClick={onTextDoubleClick}
              onArrowHandleDragMove={onArrowHandleDragMove}
              onArrowHandleDragEnd={onArrowHandleDragEnd}
              onArrowControlPointDragMove={onArrowControlPointDragMove}
              onArrowControlPointDragEnd={onArrowControlPointDragEnd}
              onPenDragEnd={onPenDragEnd}
              onSpotlightLiveMove={onSpotlightLiveMove}
              onMagnifySourceDrag={onMagnifySourceDrag}
            />
          </div>
          {renderOverlay?.({
            left: stageLeft,
            top: stageTop,
            width: stageWidth,
            height: stageHeight,
          })}
        </div>
      )}
    </div>
  );
};

export default EditorCanvasShell;
