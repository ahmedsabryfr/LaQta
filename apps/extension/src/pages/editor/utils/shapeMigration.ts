// Brings shapes saved by older builds up to the current shape model: the text styles that became
// presets, and the highlighter that became a blended marker. Optional fields added later
// (an ellipse's radiusY, a shape fill, a magnifier's zoom and frame) are checked so a damaged
// record draws as the shape it was. Layer fields (name, hidden, locked,
// group) are checked too, so a damaged record can't hide or lock a shape by accident. Used when an autosaved session is
// restored and, defensively, by the renderers, so an old shape never draws wrong.
import type {
  AnnotationShape,
  CircleShape,
  HighlighterBlend,
  HighlighterMode,
  HighlighterShape,
  MagnifyShape,
  RectShape,
  ShapeFill,
  TextShape,
  TextStyleMode,
} from '@/types/annotation';
import { DEFAULT_MAGNIFY_ZOOM, MIN_MAGNIFY_RADIUS, clampMagnifyZoom } from './magnifyGeometry';

const TEXT_STYLES: readonly TextStyleMode[] = ['plain', 'halo', 'label', 'note', 'key'];
const HIGHLIGHTER_MODES: readonly HighlighterMode[] = ['line', 'underline', 'box', 'freehand'];

/** The default highlight colour for old shapes that stored none. */
const FALLBACK_MARKER = '#fde047';

/**
 * Shadow and Outline become Halo, Plate becomes Label. A text without a style predates the
 * field, when the default was Shadow, so it becomes Halo too.
 */
export const normalizeTextStyle = (style: unknown): TextStyleMode => {
  if (typeof style === 'string' && (TEXT_STYLES as readonly string[]).includes(style)) {
    return style as TextStyleMode;
  }
  if (style === 'plate') return 'label';
  return 'halo';
};

/** Box was called 'rect' and Freehand 'chisel'; a mode-less shape is told apart by its points. */
export const normalizeHighlighterMode = (
  mode: unknown,
  shape?: { points?: unknown }
): HighlighterMode => {
  if (typeof mode === 'string' && (HIGHLIGHTER_MODES as readonly string[]).includes(mode)) {
    return mode as HighlighterMode;
  }
  if (mode === 'chisel') return 'freehand';
  if (mode === 'rect') return 'box';
  return Array.isArray(shape?.points) && shape.points.length > 0 ? 'freehand' : 'box';
};

const normalizeBlend = (blend: unknown): HighlighterBlend =>
  blend === 'lighten' ? 'lighten' : 'multiply';

type LegacyText = TextShape & { shadowStrength?: unknown };

const migrateText = (shape: LegacyText): TextShape => {
  const style = normalizeTextStyle(shape.style);
  if (style === shape.style && !('shadowStrength' in shape)) return shape;
  const { shadowStrength: _dropped, ...rest } = shape;
  return { ...rest, style };
};

type LegacyHighlighter = Omit<HighlighterShape, 'mode' | 'color' | 'blend'> & {
  mode?: unknown;
  color?: unknown;
  blend?: unknown;
  fill?: unknown;
  stroke?: unknown;
  chiselHeight?: unknown;
  lineCap?: unknown;
  lineJoin?: unknown;
};

const isCurrentHighlighter = (shape: LegacyHighlighter) =>
  (HIGHLIGHTER_MODES as readonly unknown[]).includes(shape.mode) &&
  typeof shape.color === 'string' &&
  (shape.blend === 'multiply' || shape.blend === 'lighten') &&
  shape.opacity === undefined &&
  !('fill' in shape) &&
  !('stroke' in shape) &&
  !('chiselHeight' in shape);

/**
 * Old highlights were a 35% wash in normal blending, stored as a filled rect or a chisel
 * stroke. They become opaque markers that multiply: the colour carries over, the wash opacity
 * is dropped (a marker no longer has one), and a chisel keeps its height as its stroke width.
 */
const migrateHighlighter = (shape: LegacyHighlighter): HighlighterShape => {
  if (isCurrentHighlighter(shape)) return shape as HighlighterShape;
  const {
    fill,
    stroke,
    chiselHeight,
    lineCap: _lineCap,
    lineJoin: _lineJoin,
    opacity: _opacity,
    ...rest
  } = shape;
  const mode = normalizeHighlighterMode(shape.mode, shape);
  const color =
    typeof shape.color === 'string'
      ? shape.color
      : typeof fill === 'string'
        ? fill
        : typeof stroke === 'string'
          ? stroke
          : FALLBACK_MARKER;
  const next: HighlighterShape = {
    ...(rest as Omit<HighlighterShape, 'mode' | 'color' | 'blend'>),
    mode,
    color,
    blend: normalizeBlend(shape.blend),
  };
  if (mode === 'freehand') {
    const width =
      typeof chiselHeight === 'number' && chiselHeight > 0 ? chiselHeight : shape.strokeWidth;
    next.strokeWidth = typeof width === 'number' && width > 0 ? width : 18;
  }
  return next;
};

const SHAPE_FILLS: readonly ShapeFill[] = ['tint', 'solid'];

/** A rect or circle fill that isn't Tint or Solid is no fill: the field is dropped. */
const dropInvalidFill = <T extends RectShape | CircleShape>(shape: T): T => {
  if (!('fill' in shape) || (SHAPE_FILLS as readonly unknown[]).includes(shape.fill)) return shape;
  const { fill: _dropped, ...rest } = shape;
  return rest as T;
};

/** An ellipse radius that isn't a positive number makes the shape the circle it was before. */
const migrateCircle = (shape: CircleShape): CircleShape => {
  const next = dropInvalidFill(shape);
  if (!('radiusY' in next)) return next;
  const { radiusY } = next;
  if (typeof radiusY === 'number' && Number.isFinite(radiusY) && radiusY > 0) return next;
  const { radiusY: _dropped, ...rest } = next;
  return rest;
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * A magnifier with every field usable: zoom within range, a known frame, a connector flag and a
 * radius big enough to see. The same object when it already is.
 */
const migrateMagnify = (shape: MagnifyShape): MagnifyShape => {
  const zoom = isFiniteNumber(shape.zoom) ? clampMagnifyZoom(shape.zoom) : DEFAULT_MAGNIFY_ZOOM;
  const frame = shape.frame === 'rounded' ? 'rounded' : 'circle';
  const connector = typeof shape.connector === 'boolean' ? shape.connector : true;
  const radius = isFiniteNumber(shape.radius)
    ? Math.max(MIN_MAGNIFY_RADIUS, shape.radius)
    : MIN_MAGNIFY_RADIUS;
  const sourceX = isFiniteNumber(shape.sourceX) ? shape.sourceX : shape.x;
  const sourceY = isFiniteNumber(shape.sourceY) ? shape.sourceY : shape.y;
  if (
    zoom === shape.zoom &&
    frame === shape.frame &&
    connector === shape.connector &&
    radius === shape.radius &&
    sourceX === shape.sourceX &&
    sourceY === shape.sourceY
  ) {
    return shape;
  }
  return { ...shape, zoom, frame, connector, radius, sourceX, sourceY };
};

const isNonEmptyString = (value: unknown) => typeof value === 'string' && value.trim() !== '';

/** Which layer fields a shape holds that aren't valid; absent fields are fine. */
const getInvalidLayerFields = (shape: AnnotationShape): string[] => {
  const fields = shape as unknown as Record<string, unknown>;
  const invalid: string[] = [];
  if ('hidden' in fields && typeof fields.hidden !== 'boolean') invalid.push('hidden');
  if ('locked' in fields && typeof fields.locked !== 'boolean') invalid.push('locked');
  if ('name' in fields && !isNonEmptyString(fields.name)) invalid.push('name');
  if ('groupId' in fields && !isNonEmptyString(fields.groupId)) invalid.push('groupId');
  // A group name only means something on a group member.
  if (
    'groupName' in fields &&
    (!isNonEmptyString(fields.groupName) || !('groupId' in fields) || invalid.includes('groupId'))
  ) {
    invalid.push('groupName');
  }
  return invalid;
};

/** Drops layer fields of the wrong type; the same object when they are all valid or absent. */
export const normalizeLayerFields = (shape: AnnotationShape): AnnotationShape => {
  const invalid = getInvalidLayerFields(shape);
  if (!invalid.length) return shape;
  const next = { ...shape } as unknown as Record<string, unknown>;
  for (const field of invalid) delete next[field];
  return next as unknown as AnnotationShape;
};

const migrateShapeModel = (shape: AnnotationShape): AnnotationShape => {
  switch (shape.type) {
    case 'text':
      return migrateText(shape as LegacyText);
    case 'highlighter':
      return migrateHighlighter(shape as unknown as LegacyHighlighter);
    case 'rect':
      return dropInvalidFill(shape);
    case 'circle':
      return migrateCircle(shape);
    case 'magnify':
      return migrateMagnify(shape);
    default:
      return shape;
  }
};

/** One shape in the current model; returns the same object when nothing needed changing. */
export const migrateShape = (shape: AnnotationShape): AnnotationShape =>
  normalizeLayerFields(migrateShapeModel(shape));

/** A list of shapes in the current model; the same array when nothing needed changing. */
export const migrateShapes = (shapes: readonly AnnotationShape[]): AnnotationShape[] => {
  let changed = false;
  const next = shapes.map((shape) => {
    const migrated = migrateShape(shape);
    if (migrated !== shape) changed = true;
    return migrated;
  });
  return changed ? next : (shapes as AnnotationShape[]);
};

/** Every entry of a saved undo history, migrated. */
export const migrateHistory = (history: readonly AnnotationShape[][]): AnnotationShape[][] =>
  history.map((entry) => migrateShapes(Array.isArray(entry) ? entry : []));
