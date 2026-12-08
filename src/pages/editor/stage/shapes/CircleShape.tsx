// Circle or ellipse annotation with an optional fill and a dashed selection highlight.
import React from 'react';
import { Ellipse } from 'react-konva';
import type { CircleShape as CircleShapeData } from '@/types/annotation';
import { getShapeFillColor } from '../../utils/shapeVariants';
import type { ShapeRendererProps } from './types';

const CircleShape = ({
  shape,
  isSelected,
  displayScale,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
}: ShapeRendererProps<CircleShapeData>) => {
  // A circle is an ellipse with equal radii; shapes without radiusY are circles.
  const radiusX = shape.radius * displayScale;
  const radiusY = (shape.radiusY ?? shape.radius) * displayScale;
  return (
    <React.Fragment key={shape.id}>
      {/* Selection highlight */}
      {isSelected && (
        <Ellipse
          x={shape.x * displayScale}
          y={shape.y * displayScale}
          radiusX={radiusX + 4}
          radiusY={radiusY + 4}
          fill="transparent"
          stroke="#6366f1"
          strokeWidth={2}
          dash={[6, 3]}
          listening={false}
          opacity={0.6}
        />
      )}
      <Ellipse
        id={shape.id}
        x={shape.x * displayScale}
        y={shape.y * displayScale}
        radiusX={radiusX}
        radiusY={radiusY}
        fill={getShapeFillColor(shape.stroke, shape.fill)}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth * displayScale}
        opacity={shape.opacity ?? 1}
        strokeScaleEnabled={false}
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

export default CircleShape;
