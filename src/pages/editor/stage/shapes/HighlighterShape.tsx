// The interactive part of a highlight: an invisible node to click, drag and resize, plus the
// selection chrome. The marker itself is painted by HighlightOverlay, which reads this node's
// live position, so a highlight being dragged moves on screen at once.
import React, { useRef } from 'react';
import type Konva from 'konva';
import { Line, Rect } from 'react-konva';
import type { HighlighterShape as HighlighterShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

const SELECTION_COLOR = '#6366f1';

const HighlighterShape = ({
  shape,
  isSelected,
  displayScale,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
  onPenDragEnd,
}: ShapeRendererProps<HighlighterShapeData>) => {
  const outlineRef = useRef<Konva.Rect>(null);
  const ds = displayScale;
  const common = {
    id: shape.id,
    draggable: isSelected,
    onClick: () => onSelectShape(shape.id),
    onTap: () => onSelectShape(shape.id),
    onMouseEnter: () => tool === 'select' && setCursor('move'),
    onMouseLeave: () => tool === 'select' && setCursor('default'),
  };

  if (shape.mode === 'freehand') {
    const points = (shape.points ?? []).map((value) => value * ds);
    const width = (shape.strokeWidth ?? 18) * ds;
    return (
      <React.Fragment key={shape.id}>
        {isSelected && (
          <Line
            points={points}
            stroke={SELECTION_COLOR}
            strokeWidth={width + 6}
            opacity={0.18}
            lineCap="butt"
            lineJoin="round"
            listening={false}
          />
        )}
        <Line
          {...common}
          points={points}
          stroke="transparent"
          strokeWidth={width}
          lineCap="butt"
          lineJoin="round"
          hitStrokeWidth={Math.max(15, width)}
          onDragEnd={(event) => onPenDragEnd(event, shape)}
        />
      </React.Fragment>
    );
  }

  const x = (shape.x ?? 0) * ds;
  const y = (shape.y ?? 0) * ds;
  const width = (shape.width ?? 0) * ds;
  const height = (shape.height ?? 0) * ds;
  return (
    <React.Fragment key={shape.id}>
      {isSelected && (
        <Rect
          ref={outlineRef}
          x={x}
          y={y}
          offsetX={3}
          offsetY={3}
          width={width + 6}
          height={height + 6}
          stroke={SELECTION_COLOR}
          strokeWidth={1.5}
          dash={[6, 3]}
          cornerRadius={6}
          listening={false}
          opacity={0.7}
        />
      )}
      <Rect
        {...common}
        x={x}
        y={y}
        width={width}
        height={height}
        fill="transparent"
        onDragMove={(event) => {
          onShapeDragMove(event.target);
          outlineRef.current?.position(event.target.position());
        }}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        onTransform={() => outlineRef.current?.visible(false)}
        onTransformEnd={(event) => {
          outlineRef.current?.visible(true);
          onShapeTransformEnd(event, shape);
        }}
      />
    </React.Fragment>
  );
};

export default HighlighterShape;
