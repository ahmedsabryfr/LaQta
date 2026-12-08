// Text annotation in one of the presets (Plain, Halo, Label, Note, Key), with selection chrome.
// The look comes from utils/textLook.ts, which the inline editor uses too.
import React, { useRef } from 'react';
import type Konva from 'konva';
import type { Context } from 'konva/lib/Context';
import { Konva as KonvaGlobal } from 'konva/lib/Global';
import { Group, Rect, Text } from 'react-konva';
import { TEXT_LINE_HEIGHT } from '../../utils/textMeasure';
import { layoutText } from '../../utils/textLook';
import { normalizeTextStyle } from '../../utils/shapeMigration';
import { EXPORT_HIDDEN_NAME } from '../../utils/exportRender';
import type { TextShape as TextShapeData } from '@/types/annotation';
import type { ShapeRendererProps } from './types';

/**
 * Draws the text with its baseline where CSS puts it in a line box, centring the font's ascent
 * and descent in each line, so the inline textarea and the committed text line up exactly.
 * Konva's default centres the em box instead, about a tenth of the font size higher. The flag is
 * global, so it is set only while this node draws.
 */
const drawTextLikeCss = (context: Context, shape: Konva.Shape) => {
  const previous = KonvaGlobal._fixTextRendering;
  KonvaGlobal._fixTextRendering = true;
  try {
    (shape as unknown as { _sceneFunc: (context: Context) => void })._sceneFunc(context);
  } finally {
    KonvaGlobal._fixTextRendering = previous;
  }
};

export const TEXT_PLACEHOLDER = 'Double-click to edit';

const TextShape = ({
  shape,
  isSelected,
  displayScale,
  imageWidth,
  tool,
  editingTextShapeId,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
  onTextDoubleClick,
}: ShapeRendererProps<TextShapeData>) => {
  // The box and the selection outline are separate nodes; they follow the text while it drags.
  const boxRef = useRef<Konva.Group>(null);
  const outlineRef = useRef<Konva.Rect>(null);
  if (shape.id === editingTextShapeId) return null;

  const isEmpty = !shape.text || shape.text.trim() === '';
  const ds = displayScale;
  const layout = layoutText(
    {
      text: isEmpty ? TEXT_PLACEHOLDER : shape.text,
      x: shape.x,
      fontSize: shape.fontSize,
      fontFamily: shape.fontFamily || 'Poppins',
      fontWeight: shape.fontWeight,
      // The placeholder is a hint, not the text: it never takes a preset's look.
      style: isEmpty ? 'plain' : normalizeTextStyle(shape.style),
      ink: shape.fill,
      autoWidth: shape.autoWidth,
      width: shape.width,
    },
    imageWidth
  );
  const { look, box } = layout;
  const rotation = shape.rotation || 0;
  const x = shape.x * ds;
  const y = shape.y * ds;
  const chrome = box ?? { x: 0, y: 0, width: layout.textWidth, height: layout.textHeight };

  return (
    <React.Fragment key={shape.id}>
      {isSelected && (
        <Rect
          ref={outlineRef}
          x={x}
          y={y}
          offsetX={-(chrome.x * ds - 4)}
          offsetY={-(chrome.y * ds - 4)}
          width={chrome.width * ds + 8}
          height={chrome.height * ds + 8}
          fill="rgba(99, 102, 241, 0.08)"
          stroke="#6366f1"
          strokeWidth={1.5}
          cornerRadius={4}
          dash={[4, 4]}
          listening={false}
          rotation={rotation}
        />
      )}
      {box && look.box && (
        <Group
          ref={boxRef}
          x={x}
          y={y}
          rotation={rotation}
          listening={false}
          opacity={shape.opacity ?? 1}
        >
          {look.box.base && (
            <Rect
              x={box.x * ds}
              y={box.y * ds + look.box.base.offsetY * ds}
              width={box.width * ds}
              height={box.height * ds}
              fill={look.box.base.color}
              cornerRadius={look.box.radius * ds}
            />
          )}
          <Rect
            x={box.x * ds}
            y={box.y * ds}
            width={box.width * ds}
            height={box.height * ds}
            fill={look.box.fill}
            cornerRadius={look.box.radius * ds}
            {...(look.box.shadow
              ? {
                  shadowColor: look.box.shadow.color,
                  shadowBlur: look.box.shadow.blur * ds,
                  shadowOffsetY: look.box.shadow.offsetY * ds,
                }
              : {})}
          />
          {look.box.stroke && look.box.strokeWidth > 0 && (
            // Inside the edge, like the editor's inset border, so the box keeps its size.
            <Rect
              x={(box.x + look.box.strokeWidth / 2) * ds}
              y={(box.y + look.box.strokeWidth / 2) * ds}
              width={(box.width - look.box.strokeWidth) * ds}
              height={(box.height - look.box.strokeWidth) * ds}
              stroke={look.box.stroke}
              strokeWidth={look.box.strokeWidth * ds}
              cornerRadius={Math.max(0, look.box.radius - look.box.strokeWidth / 2) * ds}
            />
          )}
        </Group>
      )}
      <Text
        id={shape.id}
        name={isEmpty ? EXPORT_HIDDEN_NAME : undefined}
        x={x}
        y={y}
        text={isEmpty ? TEXT_PLACEHOLDER : shape.text}
        fontSize={shape.fontSize * ds}
        lineHeight={TEXT_LINE_HEIGHT}
        sceneFunc={drawTextLikeCss}
        fontFamily={look.fontFamily}
        fill={isEmpty ? '#94a3b8' : look.textColor}
        fontStyle={isEmpty ? 'italic' : look.fontWeight === 'bold' ? 'bold' : 'normal'}
        align={shape.align ?? 'left'}
        width={layout.textWidth * ds}
        rotation={rotation}
        opacity={isEmpty ? 0.6 : (shape.opacity ?? 1)}
        {...(look.halo && !isEmpty
          ? {
              stroke: look.halo.color,
              strokeWidth: look.halo.width * ds,
              fillAfterStrokeEnabled: true,
              lineJoin: 'round' as const,
            }
          : {})}
        draggable={isSelected}
        onClick={() => onSelectShape(shape.id)}
        onTap={() => onSelectShape(shape.id)}
        onMouseEnter={() => tool === 'select' && setCursor('move')}
        onMouseLeave={() => tool === 'select' && setCursor('default')}
        onDblClick={() => onTextDoubleClick(shape)}
        onDblTap={() => onTextDoubleClick(shape)}
        onDragMove={(event) => {
          onShapeDragMove(event.target);
          const position = event.target.position();
          boxRef.current?.position(position);
          outlineRef.current?.position(position);
        }}
        onDragEnd={(event) => onShapeDragEnd(event, shape)}
        onTransformEnd={(event) => onShapeTransformEnd(event, shape)}
      />
    </React.Fragment>
  );
};

export default TextShape;
