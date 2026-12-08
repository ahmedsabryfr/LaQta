// Magnify loupe: a painter that draws the zoomed source (see magnifyPaint), an invisible frame
// node that is selected, dragged and resized like any shape, and an invisible ring over the
// source that drags the source on its own.
import React from 'react';
import type Konva from 'konva';
import type { Context } from 'konva/lib/Context';
import { Rect, Shape } from 'react-konva';
import type { MagnifyShape as MagnifyShapeData } from '@/types/annotation';
import { getFrameCornerRadius, getMagnifySourceRadius } from '../../utils/magnifyGeometry';
import {
  getMagnifyCapture,
  getMagnifyDetailWidth,
  getMagnifySourceNodeId,
  paintMagnify,
  resolveStageMagnify,
} from './magnifyPaint';
import type { ShapeRendererProps } from './types';

interface MagnifyShapeProps extends ShapeRendererProps<MagnifyShapeData> {
  image: HTMLImageElement;
}

const MagnifyShape = ({
  shape,
  image,
  isSelected,
  isMultiSelection,
  displayScale,
  imageWidth,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
  onMagnifySourceDrag,
}: MagnifyShapeProps) => {
  const radius = shape.radius * displayScale;
  const sourceHalf = getMagnifySourceRadius(shape) * displayScale;
  const naturalWidth = image.naturalWidth || image.width;
  // Image pixels per stage pixel, from the image element's own pixels (the full resolution).
  const imagePixelsPerStagePixel = imageWidth > 0 ? naturalWidth / imageWidth / displayScale : 1;
  const canDragSource = isSelected && !isMultiSelection && !shape.locked;

  return (
    <React.Fragment key={shape.id}>
      <Shape
        listening={false}
        sceneFunc={(context: Context, node: Konva.Shape) => {
          const native = (context as unknown as { _context: CanvasRenderingContext2D })._context;
          const geometry = resolveStageMagnify(shape, node.getLayer(), displayScale);
          paintMagnify(native, {
            geometry,
            image,
            imagePixelsPerStagePixel,
            capture: getMagnifyCapture(shape.id),
            stroke: shape.stroke,
            strokeWidth: shape.strokeWidth * displayScale,
            detailWidth: getMagnifyDetailWidth(shape.strokeWidth, 1) * displayScale,
            connector: shape.connector,
          });
        }}
      />
      {/* The source: invisible, dragged on its own when the loupe is the only selection. It only
          takes the pointer while selected, so it never catches clicks meant for shapes below. */}
      <Rect
        id={getMagnifySourceNodeId(shape.id)}
        listening={isSelected}
        x={shape.sourceX * displayScale}
        y={shape.sourceY * displayScale}
        width={sourceHalf * 2}
        height={sourceHalf * 2}
        offsetX={sourceHalf}
        offsetY={sourceHalf}
        cornerRadius={getFrameCornerRadius(shape.frame, sourceHalf)}
        fill="transparent"
        stroke={isSelected ? '#6366f1' : undefined}
        strokeWidth={isSelected ? 1.5 : 0}
        dash={[4, 3]}
        strokeScaleEnabled={false}
        draggable={canDragSource}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor(canDragSource ? 'move' : 'pointer')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => {
          event.cancelBubble = true;
          onMagnifySourceDrag?.(event, shape, false);
        }}
        onDragEnd={(event) => {
          event.cancelBubble = true;
          onMagnifySourceDrag?.(event, shape, true);
        }}
        onDragStart={(event) => {
          event.cancelBubble = true;
        }}
      />
      {/* The loupe: invisible frame centred on (x, y); the transformer resizes it. */}
      <Rect
        id={shape.id}
        x={shape.x * displayScale}
        y={shape.y * displayScale}
        width={radius * 2}
        height={radius * 2}
        offsetX={radius}
        offsetY={radius}
        cornerRadius={getFrameCornerRadius(shape.frame, radius)}
        fill="transparent"
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => onShapeDragMove(event.target)}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        onTransformEnd={(event) => onShapeTransformEnd(event, shape)}
      />
    </React.Fragment>
  );
};

export default MagnifyShape;
