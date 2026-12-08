// Solid cover rectangle used to hide content with a sampled background colour.
import React from 'react';
import { Rect } from 'react-konva';
import type { CoverShape as CoverShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

const CoverShape = ({
  shape,
  isSelected,
  displayScale,
  tool,
  isExporting,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
}: ShapeRendererProps<CoverShapeData>) => {
  const radius =
    typeof shape.cornerRadius === 'number'
      ? (Math.min(shape.width, shape.height) / 2) * (shape.cornerRadius / 100)
      : 2;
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
          cornerRadius={Math.max(0, radius * displayScale + 2)}
          listening={false}
          opacity={0.6}
        />
      )}
      {/* Editor-only faint outline so invisible covers remain findable */}
      {!isExporting && (
        <Rect
          x={shape.x * displayScale - 1}
          y={shape.y * displayScale - 1}
          width={shape.width * displayScale + 2}
          height={shape.height * displayScale + 2}
          fill="transparent"
          stroke="rgba(0,0,0,0.18)"
          strokeWidth={1}
          dash={[4, 3]}
          cornerRadius={Math.max(0, radius * displayScale)}
          listening={false}
          opacity={0.5}
        />
      )}
      <Rect
        id={shape.id}
        x={shape.x * displayScale}
        y={shape.y * displayScale}
        width={shape.width * displayScale}
        height={shape.height * displayScale}
        fill={shape.fill}
        opacity={shape.opacity ?? 1}
        cornerRadius={Math.max(0, radius * displayScale)}
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => onShapeDragMove(event.target)}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        onTransformEnd={(event) => onShapeTransformEnd(event, shape)}
        hitStrokeWidth={Math.max(20, displayScale * 2)}
      />
    </React.Fragment>
  );
};

export default CoverShape;
