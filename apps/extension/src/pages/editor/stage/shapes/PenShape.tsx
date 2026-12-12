// Freehand pen stroke with a selection glow.
import React from 'react';
import { Line } from 'react-konva';
import type { PenShape as PenShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

const PenShape = ({
  shape,
  isSelected,
  displayScale,
  tool,
  setCursor,
  onSelectShape,
  onPenDragEnd,
}: ShapeRendererProps<PenShapeData>) => {
  const points = shape.points.map((v) => v * displayScale);
  return (
    <React.Fragment key={shape.id}>
      {/* Selection glow behind pen stroke */}
      {isSelected && (
        <Line
          points={points}
          stroke="#6366f1"
          strokeWidth={shape.strokeWidth * displayScale + 6}
          opacity={0.25}
          lineCap="round"
          lineJoin="round"
          tension={0.3}
          listening={false}
        />
      )}
      <Line
        id={shape.id}
        points={points}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth * displayScale}
        opacity={shape.opacity ?? 1}
        lineCap="round"
        lineJoin="round"
        tension={0.3}
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragEnd={(event) => onPenDragEnd(event, shape)}
        hitStrokeWidth={Math.max(15, shape.strokeWidth * displayScale * 2)}
      />
    </React.Fragment>
  );
};

export default PenShape;
