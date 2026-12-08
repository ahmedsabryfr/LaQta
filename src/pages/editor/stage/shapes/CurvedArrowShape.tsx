// Straight-style arrow: one filled, tapered outline (shaft + head), optional halo, and handles.
import React from 'react';
import type Konva from 'konva';
import { Circle, Group, Line, Shape } from 'react-konva';
import { buildTaperedArrowOutline, getDefaultControlPoint } from '../../utils/arrowMath';
import { getContrastInk } from '../../utils/textMeasure';
import type { ArrowShape as ArrowShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

/** Trace a flat [x, y, ...] list as a path on a Konva context. */
const tracePath = (context: Konva.Context, points: number[], close: boolean) => {
  context.beginPath();
  if (points.length < 2) return;
  context.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
  if (close) context.closePath();
};

const CurvedArrowShape = ({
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
  onArrowControlPointDragMove,
  onArrowControlPointDragEnd,
}: ShapeRendererProps<ArrowShapeData>) => {
  const [x1, y1, x2, y2] = shape.points.map((v) => v * displayScale);

  // Get control point (if not set, use midpoint)
  const defaultCp = getDefaultControlPoint(x1, y1, x2, y2);
  const cp = shape.controlPoint
    ? { x: shape.controlPoint.x * displayScale, y: shape.controlPoint.y * displayScale }
    : defaultCp;

  const strokePx = shape.strokeWidth * displayScale;
  const { outline, centerline } = buildTaperedArrowOutline({
    x1,
    y1,
    cpX: cp.x,
    cpY: cp.y,
    x2,
    y2,
    strokeWidth: strokePx,
  });

  // The halo is a stroke drawn under the fill, so only its outer half shows: stroking at twice
  // the ring width leaves a ring of max(2, w/2) outside the ink, matching the sketched halo.
  const haloWidth = shape.halo ? Math.max(2, strokePx * 0.5) : 0;
  const hitWidth = Math.max(20, strokePx * 3);

  // Hit area: the outline itself plus a wide stroke along the centre line, so thin arrows are
  // easy to grab. Stroke width on the hit canvas comes from hitStrokeWidth.
  const hitFunc = (context: Konva.Context, node: Konva.Shape) => {
    tracePath(context, outline, true);
    context.fillShape(node);
    tracePath(context, centerline, false);
    context.strokeShape(node);
  };

  const handleRadius = 10;
  const handleStrokeWidth = 2.5;
  const controlHandleRadius = 8;

  return (
    <React.Fragment key={shape.id}>
      {/* Selection glow behind arrow */}
      {isSelected && (
        <Line
          points={outline}
          closed
          fill="#6366f1"
          stroke="#6366f1"
          strokeWidth={haloWidth * 2 + 6}
          lineJoin="round"
          opacity={0.25}
          listening={false}
        />
      )}

      {/* Arrow: shaft and head as one filled outline, so translucency has no overlap seam.
          A closed Line (a Konva Shape) keeps getClientRect accurate for drag snapping. */}
      <Line
        id={shape.id}
        points={outline}
        closed
        fill={shape.stroke}
        stroke={shape.halo ? getContrastInk(shape.stroke) : undefined}
        strokeWidth={haloWidth * 2}
        fillAfterStrokeEnabled
        lineJoin="round"
        lineCap="round"
        opacity={shape.opacity ?? 1}
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => onShapeDragMove(event.target)}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        hitFunc={hitFunc}
        hitStrokeWidth={hitWidth}
      />

      {/* Endpoint and control point handles when it is the only, unlocked selection */}
      {isSelected && !isMultiSelection && !shape.locked && (
        <>
          {/* Start point handle (tail) */}
          <Group
            x={x1}
            y={y1}
            draggable
            onDragMove={(event) => onArrowHandleDragMove(event, shape, 0)}
            onDragEnd={(event) => onArrowHandleDragEnd(event, shape, 0)}
            onMouseEnter={() => setCursor('grab')}
            onMouseLeave={() => setCursor('default')}
          >
            <Circle radius={handleRadius + 3} fill="rgba(99, 102, 241, 0.15)" />
            <Circle
              radius={handleRadius}
              fill="#ffffff"
              stroke="#6366f1"
              strokeWidth={handleStrokeWidth}
              shadowColor="rgba(0,0,0,0.2)"
              shadowBlur={4}
              shadowOffsetY={1}
            />
            <Circle radius={3} fill="#6366f1" />
          </Group>

          {/* Control point handle (for bending the curve) */}
          <Group
            x={cp.x}
            y={cp.y}
            draggable
            onDragMove={(event) => onArrowControlPointDragMove(event, shape)}
            onDragEnd={(event) => onArrowControlPointDragEnd(event, shape)}
            onMouseEnter={() => setCursor('grab')}
            onMouseLeave={() => setCursor('default')}
          >
            {/* Connection lines to endpoints */}
            <Line
              points={[x1 - cp.x, y1 - cp.y, 0, 0]}
              stroke="#6366f1"
              strokeWidth={1}
              dash={[4, 4]}
              opacity={0.5}
              listening={false}
            />
            <Line
              points={[0, 0, x2 - cp.x, y2 - cp.y]}
              stroke="#6366f1"
              strokeWidth={1}
              dash={[4, 4]}
              opacity={0.5}
              listening={false}
            />
            {/* Control point circle */}
            <Circle radius={controlHandleRadius + 2} fill="rgba(99, 102, 241, 0.15)" />
            <Circle
              radius={controlHandleRadius}
              fill="#ffffff"
              stroke="#6366f1"
              strokeWidth={2}
              shadowColor="rgba(0,0,0,0.15)"
              shadowBlur={3}
            />
            {/* Diamond/curve indicator inside */}
            <Shape
              sceneFunc={(context, shapeNode) => {
                const s = 3;
                context.beginPath();
                context.moveTo(0, -s);
                context.lineTo(s, 0);
                context.lineTo(0, s);
                context.lineTo(-s, 0);
                context.closePath();
                context.fillStrokeShape(shapeNode);
              }}
              fill="#6366f1"
              listening={false}
            />
          </Group>

          {/* End point handle (head) */}
          <Group
            x={x2}
            y={y2}
            draggable
            onDragMove={(event) => onArrowHandleDragMove(event, shape, 2)}
            onDragEnd={(event) => onArrowHandleDragEnd(event, shape, 2)}
            onMouseEnter={() => setCursor('grab')}
            onMouseLeave={() => setCursor('default')}
          >
            <Circle radius={handleRadius + 3} fill="rgba(99, 102, 241, 0.15)" />
            <Circle
              radius={handleRadius}
              fill="#ffffff"
              stroke="#6366f1"
              strokeWidth={handleStrokeWidth}
              shadowColor="rgba(0,0,0,0.2)"
              shadowBlur={4}
              shadowOffsetY={1}
            />
            <Line points={[-3, 0, 3, 0]} stroke="#6366f1" strokeWidth={2} lineCap="round" />
            <Line
              points={[1, -3, 3, 0, 1, 3]}
              stroke="#6366f1"
              strokeWidth={2}
              lineCap="round"
              lineJoin="round"
            />
          </Group>
        </>
      )}
    </React.Fragment>
  );
};

export default CurvedArrowShape;
