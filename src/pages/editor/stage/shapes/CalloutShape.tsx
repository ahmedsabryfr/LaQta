// Numbered step badge: Solid (a filled disc) or Ring (white disc, coloured ring and number).
import { Circle, Group, Text } from 'react-konva';
import type { CalloutShape as CalloutShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

const CalloutShape = ({
  shape,
  isSelected,
  displayScale,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
}: ShapeRendererProps<CalloutShapeData>) => {
  const r = shape.radius * displayScale;
  const calloutText = String(shape.number);
  const calloutFontSize =
    calloutText.length >= 3 ? r * 0.68 : calloutText.length === 2 ? r * 0.88 : r * 1.1;
  const isRing = shape.stepStyle === 'ring';
  const ringWidth = r * 0.2;
  return (
    <Group
      key={shape.id}
      id={shape.id}
      x={shape.x * displayScale}
      y={shape.y * displayScale}
      draggable={isSelected}
      onClick={() => onSelectShape(shape.id)}
      onTap={() => onSelectShape(shape.id)}
      onMouseEnter={() => tool === 'select' && setCursor('move')}
      onMouseLeave={() => tool === 'select' && setCursor('default')}
      onDragMove={(event) => onShapeDragMove(event.target)}
      onDragEnd={(event) => onShapeDragEnd(event, shape)}
    >
      {/* Selection ring */}
      {isSelected && (
        <Circle
          x={0}
          y={0}
          radius={r + 5}
          fill="transparent"
          stroke="#6366f1"
          strokeWidth={2}
          dash={[4, 3]}
          opacity={0.7}
        />
      )}
      <Circle
        x={0}
        y={0}
        radius={isRing ? r - ringWidth / 2 : r}
        fill={isRing ? '#ffffff' : shape.fill}
        {...(isRing ? { stroke: shape.fill, strokeWidth: ringWidth } : {})}
        opacity={shape.opacity ?? 1}
        shadowColor="rgba(0,0,0,0.3)"
        shadowBlur={4}
        shadowOffsetY={2}
      />
      <Text
        x={-r}
        y={-r}
        width={r * 2}
        height={r * 2}
        align="center"
        verticalAlign="middle"
        text={calloutText}
        fontSize={calloutFontSize}
        fontFamily="Poppins"
        fontStyle="bold"
        fill={isRing ? shape.fill : '#ffffff'}
        opacity={isRing ? (shape.opacity ?? 1) : 1}
      />
    </Group>
  );
};

export default CalloutShape;
