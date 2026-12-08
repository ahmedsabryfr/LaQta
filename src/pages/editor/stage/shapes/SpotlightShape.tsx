// Spotlight hole handle: the draggable/resizable rect over the shared dim overlay.
import React from 'react';
import { Rect } from 'react-konva';
import type { SpotlightShape as SpotlightShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';
import { getSpotlightHole } from './spotlightGeometry';

const SpotlightShape = ({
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
  onSpotlightLiveMove,
}: ShapeRendererProps<SpotlightShapeData>) => {
  const {
    x: hx,
    y: hy,
    width: hw,
    height: hh,
    radius: holeRadius,
  } = getSpotlightHole(shape, displayScale);
  return (
    <React.Fragment key={shape.id}>
      {/* Editor-only crisp outline around the hole; hidden on export */}
      {!isExporting && (
        <Rect
          x={hx - 1.5}
          y={hy - 1.5}
          width={hw + 3}
          height={hh + 3}
          fill="transparent"
          stroke="rgba(255,255,255,0.85)"
          strokeWidth={1.5}
          cornerRadius={holeRadius > 0 ? holeRadius + 1 : 0}
          listening={false}
        />
      )}
      {isSelected && (
        <Rect
          x={hx - 3}
          y={hy - 3}
          width={hw + 6}
          height={hh + 6}
          fill="transparent"
          stroke="#6366f1"
          strokeWidth={2}
          dash={[6, 3]}
          cornerRadius={Math.min(holeRadius + 2, (hw + 6) / 2)}
          listening={false}
          opacity={0.9}
        />
      )}
      <Rect
        id={shape.id}
        x={hx}
        y={hy}
        width={hw}
        height={hh}
        fill="transparent"
        cornerRadius={holeRadius}
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => {
          const node = event.target;
          onShapeDragMove(node);
          // Keep shape state in sync live so the dim overlay tracks the hole.
          const nextX = node.x() / displayScale;
          const nextY = node.y() / displayScale;
          if (Math.round(nextX) !== shape.x || Math.round(nextY) !== shape.y) {
            onSpotlightLiveMove?.(shape.id, nextX, nextY);
          }
        }}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        onTransformEnd={(event) => onShapeTransformEnd(event, shape)}
        hitStrokeWidth={Math.max(20, displayScale * 2)}
      />
    </React.Fragment>
  );
};

export default SpotlightShape;
