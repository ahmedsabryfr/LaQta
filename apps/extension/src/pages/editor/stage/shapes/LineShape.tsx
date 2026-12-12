// Straight line annotation with endpoint handles when it is the only selection.
import React from 'react';
import { Circle, Group, Line } from 'react-konva';
import type { LineShape as LineShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

const HANDLE_RADIUS = 9;

const LineShape = ({
  shape,
  isSelected,
  isMultiSelection,
  displayScale,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onArrowHandleDragMove,
  onArrowHandleDragEnd,
}: ShapeRendererProps<LineShapeData>) => {
  const points = shape.points.map((value) => value * displayScale);
  const strokePx = shape.strokeWidth * displayScale;
  const showHandles = isSelected && !isMultiSelection && !shape.locked;

  return (
    <React.Fragment key={shape.id}>
      {isSelected && (
        <Line
          points={points}
          stroke="#6366f1"
          strokeWidth={strokePx + 6}
          opacity={0.25}
          lineCap="round"
          listening={false}
        />
      )}
      <Line
        id={shape.id}
        points={points}
        stroke={shape.stroke}
        strokeWidth={strokePx}
        opacity={shape.opacity ?? 1}
        lineCap="round"
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => onShapeDragMove(event.target)}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        hitStrokeWidth={Math.max(20, strokePx * 3)}
      />
      {showHandles &&
        [0, 2].map((pointIndex) => (
          <Group
            key={pointIndex}
            x={points[pointIndex]}
            y={points[pointIndex + 1]}
            draggable
            onDragMove={(event) => onArrowHandleDragMove(event, shape, pointIndex)}
            onDragEnd={(event) => onArrowHandleDragEnd(event, shape, pointIndex)}
            onMouseEnter={() => setCursor('grab')}
            onMouseLeave={() => setCursor('default')}
          >
            <Circle radius={HANDLE_RADIUS + 3} fill="rgba(99, 102, 241, 0.15)" />
            <Circle
              radius={HANDLE_RADIUS}
              fill="#ffffff"
              stroke="#6366f1"
              strokeWidth={2.5}
              shadowColor="rgba(0,0,0,0.2)"
              shadowBlur={4}
              shadowOffsetY={1}
            />
            <Circle radius={3} fill="#6366f1" />
          </Group>
        ))}
    </React.Fragment>
  );
};

export default LineShape;
