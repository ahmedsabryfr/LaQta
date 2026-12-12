// Hand-drawn style arrow with wing arrowheads and handles when selected.
import React from 'react';
import { Circle, Group, Line, Shape } from 'react-konva';
import {
  calculateBezierPoints,
  getDefaultControlPoint,
  getBezierTangentAngle,
  shortenBezierEnd,
  calculateSketchedArrowhead,
  getSketchedArrowheadBackoff,
  getSketchedHeadSize,
  approximateBezierLength,
} from '../../utils/arrowMath';
import { getContrastInk } from '../../utils/textMeasure';
import type { ArrowShape as ArrowShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

const SketchedArrowShape = ({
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

  const defaultCp = getDefaultControlPoint(x1, y1, x2, y2);
  const cp = shape.controlPoint
    ? { x: shape.controlPoint.x * displayScale, y: shape.controlPoint.y * displayScale }
    : defaultCp;

  const strokePx = shape.strokeWidth * displayScale;
  // Head size in image pixels from the arrow's length, so a short arrow gets a smaller head;
  // stage pixels are the same arrow scaled by displayScale.
  const lengthImage =
    displayScale > 0 ? approximateBezierLength(x1, y1, cp.x, cp.y, x2, y2) / displayScale : 0;
  const arrowSize =
    getSketchedHeadSize(shape.pointerSize || 18, shape.strokeWidth, lengthImage) * displayScale;
  const shaftOffset = Math.max(1, getSketchedArrowheadBackoff(arrowSize) + strokePx * 0.5);
  const { t: shaftT } = shortenBezierEnd(x1, y1, cp.x, cp.y, x2, y2, shaftOffset);
  const safeT = Math.min(1, Math.max(0, shaftT));

  const shaftPoints = calculateBezierPoints(x1, y1, cp.x, cp.y, x2, y2, 30, safeT);
  const endAngle = getBezierTangentAngle(1, x1, y1, cp.x, cp.y, x2, y2);
  const arrowheadWings = calculateSketchedArrowhead(x2, y2, endAngle, arrowSize);

  // Halo: the same strokes, wider and in a contrasting ink, drawn underneath.
  const haloWidth = strokePx + Math.max(2, strokePx * 0.5) * 2;
  const haloColor = getContrastInk(shape.stroke);
  const haloPaths = [shaftPoints, arrowheadWings.left, arrowheadWings.right];

  const handleRadius = 10;
  const handleStrokeWidth = 2.5;
  const controlHandleRadius = 8;

  return (
    <React.Fragment key={shape.id}>
      {/* Selection glow behind arrow */}
      {isSelected && (
        <Line
          points={shaftPoints}
          stroke="#6366f1"
          strokeWidth={strokePx + 6}
          opacity={0.25}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}

      {/* Halo under the shaft and wings */}
      {shape.halo && (
        <Shape
          sceneFunc={(context, shapeNode) => {
            // One path for all three strokes, so a translucent halo has no darker overlaps.
            // It follows the shaft while the arrow is dragged.
            const shaft = shapeNode.getLayer()?.findOne(`#${shape.id}`);
            const dx = shaft?.x() ?? 0;
            const dy = shaft?.y() ?? 0;
            context.beginPath();
            haloPaths.forEach((points) => {
              context.moveTo(points[0] + dx, points[1] + dy);
              for (let i = 2; i < points.length; i += 2) {
                context.lineTo(points[i] + dx, points[i + 1] + dy);
              }
            });
            context.strokeShape(shapeNode);
          }}
          stroke={haloColor}
          strokeWidth={haloWidth}
          opacity={shape.opacity ?? 1}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}

      {/* Main arrow shaft */}
      <Line
        id={shape.id}
        points={shaftPoints}
        stroke={shape.stroke}
        strokeWidth={strokePx}
        opacity={shape.opacity ?? 1}
        lineCap="round"
        lineJoin="round"
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDragMove={(event) => onShapeDragMove(event.target)}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        hitStrokeWidth={Math.max(20, strokePx * 3)}
      />

      {/* Left arrowhead wing */}
      <Line
        points={arrowheadWings.left}
        stroke={shape.stroke}
        strokeWidth={strokePx}
        opacity={shape.opacity ?? 1}
        lineCap="round"
        lineJoin="round"
        listening={false}
      />

      {/* Right arrowhead wing */}
      <Line
        points={arrowheadWings.right}
        stroke={shape.stroke}
        strokeWidth={strokePx}
        opacity={shape.opacity ?? 1}
        lineCap="round"
        lineJoin="round"
        listening={false}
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
            <Circle radius={controlHandleRadius + 2} fill="rgba(99, 102, 241, 0.15)" />
            <Circle
              radius={controlHandleRadius}
              fill="#ffffff"
              stroke="#6366f1"
              strokeWidth={2}
              shadowColor="rgba(0,0,0,0.15)"
              shadowBlur={3}
            />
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

export default SketchedArrowShape;
