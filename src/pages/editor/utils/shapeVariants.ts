// Turning a selected shape into another variant of its rail entry: a rectangle into an ellipse
// and back, or a redaction between Pixelate, Blur and Solid. The box stays where it is and the
// layer fields (name, hidden, locked, group) and the id carry over, so the result is one undo
// step that keeps the selection. Pure, so it is tested without a canvas.
import type {
  AnnotationShape,
  BlurShape,
  BlurStyle,
  CircleShape,
  CoverShape,
  RectShape,
} from '@/types/annotation';
import { snapRedactionBox } from './redaction';

/** What a redaction can become; Pixelate and Blur are both the `blur` shape. */
export type RedactionVariant = BlurStyle | 'solid';
/** The boxed shapes of the Shape tool that convert into each other (a line has no box). */
export type BoxShapeVariant = 'rect' | 'circle';

const LAYER_FIELDS = ['opacity', 'name', 'hidden', 'locked', 'groupId', 'groupName'] as const;

/** The id and layer fields a converted shape keeps from the original. */
const carryOver = (shape: AnnotationShape) => {
  const kept: Record<string, unknown> = { id: shape.id };
  for (const field of LAYER_FIELDS) {
    if (shape[field] !== undefined) kept[field] = shape[field];
  }
  return kept as Pick<AnnotationShape, 'id' | (typeof LAYER_FIELDS)[number]>;
};

export const getRedactionVariant = (shape: BlurShape | CoverShape): RedactionVariant =>
  shape.type === 'cover' ? 'solid' : shape.style === 'pixelate' ? 'pixelate' : 'gaussian';

export interface RedactionDefaults {
  /** Cover colour: the Solid tool's colour, which is what the eyedropper last picked. */
  coverColor: string;
  coverCornerRadius: number;
  /** Blur or pixelate strength in image pixels. */
  blurRadius: number;
}

/**
 * The redaction as another variant, or null when it already is that variant. Blur and pixelate
 * only change style; a cover becomes a blur box on whole image pixels; a blur box becomes a
 * cover in the Solid tool's colour. Redactions are always opaque, so opacity is not carried.
 */
export const convertRedaction = (
  shape: BlurShape | CoverShape,
  variant: RedactionVariant,
  defaults: RedactionDefaults
): BlurShape | CoverShape | null => {
  if (getRedactionVariant(shape) === variant) return null;
  const { opacity: _opacity, ...kept } = carryOver(shape);
  const box = { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
  if (variant === 'solid') {
    return {
      ...kept,
      type: 'cover',
      ...box,
      fill: defaults.coverColor,
      cornerRadius: defaults.coverCornerRadius,
      opacity: 1,
    };
  }
  if (shape.type === 'blur') return { ...shape, style: variant };
  return {
    ...kept,
    type: 'blur',
    ...snapRedactionBox(box),
    blurRadius: defaults.blurRadius,
    style: variant,
    opacity: 1,
  };
};

/**
 * A rectangle as an ellipse in the same box, or an ellipse as a rectangle around it; null when
 * it is already that shape. Stroke, fill and opacity carry over; a rectangle made from an
 * ellipse gets `cornerRadius` (the Rectangle tool's).
 */
export const convertBoxShape = (
  shape: RectShape | CircleShape,
  variant: BoxShapeVariant,
  cornerRadius: number
): RectShape | CircleShape | null => {
  if (shape.type === variant) return null;
  const look = {
    stroke: shape.stroke,
    strokeWidth: shape.strokeWidth,
    ...(shape.fill ? { fill: shape.fill } : {}),
  };
  if (shape.type === 'rect') {
    const radius = Math.abs(shape.width) / 2;
    const radiusY = Math.abs(shape.height) / 2;
    return {
      ...carryOver(shape),
      type: 'circle',
      x: shape.x + shape.width / 2,
      y: shape.y + shape.height / 2,
      radius,
      ...(radiusY !== radius ? { radiusY } : {}),
      ...look,
    };
  }
  const radiusY = shape.radiusY ?? shape.radius;
  return {
    ...carryOver(shape),
    type: 'rect',
    x: shape.x - shape.radius,
    y: shape.y - radiusY,
    width: shape.radius * 2,
    height: radiusY * 2,
    cornerRadius,
    ...look,
  };
};

/** How strongly a Tint fill shows the stroke colour. */
export const SHAPE_TINT_ALPHA = 0.2;

/**
 * The canvas fill for a rectangle or ellipse: transparent without a fill, the stroke colour for
 * Solid, and the stroke colour at SHAPE_TINT_ALPHA for Tint. Colours that are not six-digit hex
 * (none are stored, but a damaged session could hold one) fill solid rather than not at all.
 */
export const getShapeFillColor = (stroke: string, fill: RectShape['fill']): string => {
  if (!fill) return 'transparent';
  if (fill === 'solid') return stroke;
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(stroke);
  if (!match) return stroke;
  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16));
  return `rgba(${r}, ${g}, ${b}, ${SHAPE_TINT_ALPHA})`;
};
