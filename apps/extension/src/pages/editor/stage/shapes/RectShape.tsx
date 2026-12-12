// Rectangle annotation with rounded corners, an optional fill and a dashed selection highlight.
import React from 'react';
import { Rect } from 'react-konva';
import type { RectShape as RectShapeData } from '@/types/annotation';
import { getShapeFillColor } from '../../utils/shapeVariants';
import type { ShapeRendererProps } from './types';

const RectShape = ({
  shape,
  isSelected,
  displayScale,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
}: ShapeRendererProps<RectShapeData>) => {
  return (
    <React.Fragment key={shape.id}>
      {/* Selection highlight */}
      {isSelected && (
        <Rect
          x={shape.x * displayScale - 3}
          y={shape.y * displayScale - 3}
          width={shape.width * displayScale + 6}
          height={shape.height * displayScale + 6}
          fill="transparent"
          stroke="#6366f1"
          strokeWidth={2}
          dash={[6, 3]}
          cornerRadius={2}
          listening={false}
          opacity={0.6}
        />
      )}
      <Rect
        id={shape.id}
        x={shape.x * displayScale}
        y={shape.y * displayScale}
        width={shape.width * displayScale}
        height={shape.height * displayScale}
        fill={getShapeFillColor(shape.stroke, shape.fill)}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth * displayScale}
        opacity={shape.opacity ?? 1}
        strokeScaleEnabled={false}
        cornerRadius={
          (Math.min(shape.width, shape.height) / 2) *
          ((shape.cornerRadius ?? 20) / 100) *
          displayScale
        }
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => onShapeDragMove(event.target)}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        onTransformEnd={(event) => onShapeTransformEnd(event, shape)}
        hitStrokeWidth={Math.max(15, shape.strokeWidth * displayScale * 2)}
      />
    </React.Fragment>
  );
};

export default RectShape;
