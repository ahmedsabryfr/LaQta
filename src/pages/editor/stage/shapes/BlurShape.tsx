// Blur/pixelate redaction region: the source image redacted at image resolution, opaque inside the box.
import React, { useEffect, useMemo } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Image as KonvaImage, Rect } from 'react-konva';
import type { BlurShape as BlurShapeData } from '@/types/annotation';
import type { ShapeRenderContext } from './types';
import { getRedactionPixelBox, getRedactionStrength, renderRedaction } from '../../utils/redaction';

const BlurShape = ({
  image,
  shape,
  displayScale,
  isSelected,
  tool,
  setCursor,
  onSelectShape,
  onShapeDragMove,
  onShapeDragEnd,
  onShapeTransformEnd,
}: Pick<
  ShapeRenderContext,
  | 'displayScale'
  | 'tool'
  | 'setCursor'
  | 'onSelectShape'
  | 'onShapeDragMove'
  | 'onShapeDragEnd'
  | 'onShapeTransformEnd'
> & { image: HTMLImageElement; shape: BlurShapeData; isSelected: boolean }) => {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const style = shape.style === 'pixelate' ? 'pixelate' : 'gaussian';

  const box = getRedactionPixelBox(shape, imageWidth, imageHeight);
  const boxX = box?.x ?? Math.round(shape.x);
  const boxY = box?.y ?? Math.round(shape.y);
  const boxWidth = box?.width ?? Math.max(1, Math.round(shape.width));
  const boxHeight = box?.height ?? Math.max(1, Math.round(shape.height));
  const { blurRadius, blockSize } = getRedactionStrength(shape.blurRadius, boxWidth, boxHeight);
  const hasBox = Boolean(box);

  const redaction = useMemo(() => {
    if (!hasBox) return null;
    try {
      return renderRedaction({
        image,
        imageWidth,
        imageHeight,
        box: { x: boxX, y: boxY, width: boxWidth, height: boxHeight },
        style,
        strength: { blurRadius, blockSize },
      });
    } catch (error) {
      console.error('Failed to render redaction:', error);
      return null;
    }
  }, [
    hasBox,
    image,
    imageWidth,
    imageHeight,
    boxX,
    boxY,
    boxWidth,
    boxHeight,
    style,
    blurRadius,
    blockSize,
  ]);

  // Free each redaction canvas once a newer one replaces it.
  useEffect(
    () => () => {
      if (redaction) {
        redaction.width = 0;
        redaction.height = 0;
      }
    },
    [redaction]
  );

  const nodeProps = {
    id: shape.id,
    x: boxX * displayScale,
    y: boxY * displayScale,
    width: boxWidth * displayScale,
    height: boxHeight * displayScale,
    draggable: isSelected,
    onClick: () => onSelectShape(shape.id),
    onTap: () => onSelectShape(shape.id),
    onMouseEnter: () => tool === 'select' && setCursor('move'),
    onMouseLeave: () => tool === 'select' && setCursor('default'),
    onDragMove: (event: KonvaEventObject<DragEvent>) => onShapeDragMove(event.target),
    onDragEnd: (event: KonvaEventObject<DragEvent>) => onShapeDragEnd(event, shape),
    onTransformEnd: (event: KonvaEventObject<Event>) => onShapeTransformEnd(event, shape),
  };

  return (
    <React.Fragment>
      {isSelected && (
        <Rect
          x={boxX * displayScale - 3}
          y={boxY * displayScale - 3}
          width={boxWidth * displayScale + 6}
          height={boxHeight * displayScale + 6}
          fill="transparent"
          stroke="#6366f1"
          strokeWidth={2}
          dash={[6, 3]}
          cornerRadius={6}
          listening={false}
          opacity={0.6}
        />
      )}
      {/* Always opaque, whatever the shape's opacity: a see-through redaction would not hide anything. */}
      {redaction ? (
        <KonvaImage {...nodeProps} image={redaction} />
      ) : (
        <Rect {...nodeProps} fill="transparent" />
      )}
    </React.Fragment>
  );
};

export default BlurShape;
