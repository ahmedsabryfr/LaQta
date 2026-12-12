// Per-tool styles: each drawing tool keeps its own colour, opacity, size and variant, and a
// selected shape is styled on its own without touching the tool's defaults. Sizes here are 1x
// control units; shapes store image pixels (see resolutionScale.ts).
import type {
  AnnotationShape,
  AnnotationTool,
  ArrowStyle,
  BlurStyle,
  HighlighterMode,
  HighlighterShape,
  MagnifyFrame,
  MarkerTone,
  ShapeFill,
  SpotlightEffect,
  StepStyle,
  TextAlign,
  TextStyleMode,
  TextWeight,
} from '@/types/annotation';
import { DEFAULT_SPOTLIGHT_DIM_OPACITY, DEFAULT_TEXT_STYLE } from '../constants';
import { toControlSize, toStoredSize } from './resolutionScale';
import { DEFAULT_MAGNIFY_ZOOM, clampMagnifyZoom } from './magnifyGeometry';
import { normalizeHighlighterMode, normalizeTextStyle } from './shapeMigration';

export type StyledTool = Exclude<AnnotationTool, 'select' | 'crop'>;

export const STYLED_TOOLS: readonly StyledTool[] = [
  'rect',
  'circle',
  'arrow',
  'text',
  'pen',
  'highlighter',
  'blur',
  'callout',
  'cover',
  'spotlight',
  'line',
  'magnify',
];

export const isStyledTool = (tool: unknown): tool is StyledTool =>
  typeof tool === 'string' && (STYLED_TOOLS as readonly string[]).includes(tool);

export interface ToolStyle {
  color: string;
  opacity: number;
  /** Stroke width, font size, blur strength or marker height, in 1x units. */
  size: number;
  /** 0–100, a percentage of the shorter side. */
  cornerRadius: number;
  arrowStyle: ArrowStyle;
  arrowHalo: boolean;
  fontFamily: string;
  textStyle: TextStyleMode;
  fontWeight: TextWeight;
  textAlign: TextAlign;
  highlighterMode: HighlighterMode;
  /** Auto, or a forced light (multiply) or dark-UI (lighten) marker. Shapes are light or dark. */
  markerTone: MarkerTone;
  blurStyle: BlurStyle;
  stepStyle: StepStyle;
  /** Steps placed with a click also get a label; a drag always places one. */
  stepLabel: boolean;
  dimOpacity: number;
  spotlightEffect: SpotlightEffect;
  /** Fill of a rectangle or ellipse, in its stroke colour. */
  shapeFill: 'none' | ShapeFill;
  /** How many times larger a magnifier shows its source. */
  magnifyZoom: number;
  magnifyFrame: MagnifyFrame;
  /** A line from the magnified spot to the loupe. */
  magnifyConnector: boolean;
}

export type ToolStyles = Record<StyledTool, ToolStyle>;
export type StyleField = keyof ToolStyle;

/** What a size control means for a tool; decides the presets and the allowed range. */
export type SizeKind = 'stroke' | 'font' | 'marker' | 'blur' | 'step';

export interface SizeScale {
  label: string;
  /** S, M, L, XL in 1x units. */
  presets: readonly [number, number, number, number];
  min: number;
  max: number;
}

export const SIZE_PRESET_LABELS = ['S', 'M', 'L', 'XL'] as const;

export const SIZE_SCALES: Record<SizeKind, SizeScale> = {
  stroke: { label: 'Stroke', presets: [2, 4, 6, 10], min: 1, max: 27 },
  font: { label: 'Size', presets: [16, 22, 30, 40], min: 8, max: 200 },
  marker: { label: 'Height', presets: [12, 18, 28, 40], min: 6, max: 80 },
  blur: { label: 'Strength', presets: [12, 24, 40, 64], min: 4, max: 80 },
  /** A step badge's radius; M is the size every step had before sizes. */
  step: { label: 'Size', presets: [13, 18, 24, 32], min: 8, max: 64 },
};

/**
 * Marker colours, light enough that multiplying them over the page keeps dark text dark. On a
 * dark UI the same hue is drawn as a deep shade that lightens the background instead.
 */
export const HIGHLIGHTER_PALETTE = ['#fde047', '#86efac', '#f9a8d4', '#93c5fd', '#fdba74'];

/** The saturated marker swatches offered before the blended marker; they map to the new ones. */
const LEGACY_HIGHLIGHTER_PALETTE = ['#facc15', '#4ade80', '#f472b6', '#60a5fa', '#fb923c'];

/** The style every tool shared before styles were per tool; tools only override what differs. */
export const BASE_STYLE: ToolStyle = {
  color: '#ef4444',
  opacity: 1,
  size: 4,
  cornerRadius: 20,
  arrowStyle: 'sketched',
  arrowHalo: false,
  fontFamily: 'Poppins',
  textStyle: DEFAULT_TEXT_STYLE,
  fontWeight: 'normal',
  textAlign: 'left',
  highlighterMode: 'line',
  markerTone: 'auto',
  blurStyle: 'gaussian',
  stepStyle: 'solid',
  stepLabel: false,
  dimOpacity: DEFAULT_SPOTLIGHT_DIM_OPACITY,
  spotlightEffect: 'dim',
  shapeFill: 'none',
  magnifyZoom: DEFAULT_MAGNIFY_ZOOM,
  magnifyFrame: 'circle',
  magnifyConnector: true,
};

export const DEFAULT_TOOL_STYLES: ToolStyles = {
  rect: { ...BASE_STYLE },
  circle: { ...BASE_STYLE },
  arrow: { ...BASE_STYLE, arrowStyle: 'straight' },
  text: { ...BASE_STYLE, size: 22 },
  pen: { ...BASE_STYLE },
  highlighter: { ...BASE_STYLE, color: HIGHLIGHTER_PALETTE[0], size: 18 },
  blur: { ...BASE_STYLE, size: 24 },
  callout: { ...BASE_STYLE, size: SIZE_SCALES.step.presets[1] },
  cover: { ...BASE_STYLE, color: '#ffffff' },
  spotlight: { ...BASE_STYLE },
  line: { ...BASE_STYLE },
  magnify: { ...BASE_STYLE },
};

/**
 * The Shape tool's variants share colour, size, opacity and fill: changing one changes them all,
 * so switching between rectangle, ellipse and line keeps the look. Corners are the rectangle's.
 */
export const SHAPE_TOOL_FAMILY: readonly StyledTool[] = ['rect', 'circle', 'line'];
export const SHAPE_FAMILY_FIELDS: readonly StyleField[] = ['color', 'size', 'opacity', 'shapeFill'];

const isShapeFamilyTool = (tool: StyledTool) => SHAPE_TOOL_FAMILY.includes(tool);

const pickFamilyFields = (style: Partial<ToolStyle>): Partial<ToolStyle> =>
  Object.fromEntries(
    SHAPE_FAMILY_FIELDS.filter((field) => style[field] !== undefined).map((field) => [
      field,
      style[field],
    ])
  );

/** The controls each tool shows, in context-bar order. Nothing else applies to it. */
export const TOOL_STYLE_FIELDS: Record<StyledTool, readonly StyleField[]> = {
  rect: ['color', 'size', 'shapeFill', 'cornerRadius', 'opacity'],
  circle: ['color', 'size', 'shapeFill', 'opacity'],
  line: ['color', 'size', 'opacity'],
  arrow: ['color', 'size', 'arrowStyle', 'arrowHalo', 'opacity'],
  text: ['textStyle', 'fontFamily', 'size', 'fontWeight', 'textAlign', 'color'],
  pen: ['color', 'size', 'opacity'],
  highlighter: ['highlighterMode', 'color', 'markerTone', 'size'],
  blur: ['blurStyle', 'size'],
  callout: ['stepStyle', 'stepLabel', 'size', 'color', 'opacity'],
  cover: ['color', 'cornerRadius'],
  spotlight: ['spotlightEffect', 'dimOpacity', 'cornerRadius'],
  magnify: ['magnifyZoom', 'magnifyFrame', 'color', 'size', 'magnifyConnector'],
};

export const TOOL_SIZE_KIND: Partial<Record<StyledTool, SizeKind>> = {
  rect: 'stroke',
  circle: 'stroke',
  line: 'stroke',
  arrow: 'stroke',
  magnify: 'stroke',
  callout: 'step',
  pen: 'stroke',
  text: 'font',
  highlighter: 'marker',
  blur: 'blur',
};

/**
 * Fields that apply right now. A fitted highlight takes its height from the text (only a
 * freehand marker has one to set), and a drawn highlight's mode is its geometry, so a selected
 * one doesn't offer it. The Key preset sets its own font. Blur-only spotlights have no dim.
 */
export const getVisibleStyleFields = (
  tool: StyledTool,
  style: ToolStyle,
  target: 'tool' | 'shape' = 'tool'
): StyleField[] =>
  TOOL_STYLE_FIELDS[tool].filter((field) => {
    if (tool === 'highlighter' && field === 'size') return style.highlighterMode === 'freehand';
    if (tool === 'highlighter' && field === 'highlighterMode') return target === 'tool';
    if (field === 'stepLabel') return target === 'tool';
    if (field === 'fontFamily') return style.textStyle !== 'key';
    if (field === 'dimOpacity') return style.spotlightEffect !== 'blur';
    return true;
  });

/** The preset a size matches, or null for a custom value. */
export const getSizePresetIndex = (kind: SizeKind, size: number): number | null => {
  const index = SIZE_SCALES[kind].presets.findIndex((preset) => preset === size);
  return index >= 0 ? index : null;
};

/* ---------- Validation ---------- */

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const ARROW_STYLES: readonly ArrowStyle[] = ['straight', 'sketched'];
const BLUR_STYLES: readonly BlurStyle[] = ['gaussian', 'pixelate'];
const MARKER_TONES: readonly MarkerTone[] = ['auto', 'light', 'dark'];
const STEP_STYLES: readonly StepStyle[] = ['solid', 'ring'];
const SPOTLIGHT_EFFECTS: readonly SpotlightEffect[] = ['dim', 'blur', 'both'];
const SHAPE_FILLS: readonly ToolStyle['shapeFill'][] = ['none', 'tint', 'solid'];
const MAGNIFY_FRAMES: readonly MagnifyFrame[] = ['circle', 'rounded'];
const TEXT_ALIGNS: readonly TextAlign[] = ['left', 'center', 'right'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const pickNumber = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

const pickEnum = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

const pickBoolean = (value: unknown, fallback: boolean) =>
  typeof value === 'boolean' ? value : fallback;

const pickColor = (value: unknown, fallback: string) =>
  typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : fallback;

/**
 * A highlighter tool style saved before the redesign: its 'rect' mode was simply the old
 * default, so it becomes the new default (Line); 'chisel' is Freehand. The old saturated
 * swatches map to their marker versions.
 */
const normalizeHighlighterToolMode = (mode: unknown, fallback: HighlighterMode) =>
  mode === 'rect' || mode === undefined ? fallback : normalizeHighlighterMode(mode);

const normalizeMarkerColor = (color: string) => {
  const legacyIndex = LEGACY_HIGHLIGHTER_PALETTE.indexOf(color);
  return legacyIndex >= 0 ? HIGHLIGHTER_PALETTE[legacyIndex] : color;
};

const normalizeToolStyle = (tool: StyledTool, value: unknown): ToolStyle => {
  const fallback = DEFAULT_TOOL_STYLES[tool];
  if (!isRecord(value)) return { ...fallback };
  const kind = TOOL_SIZE_KIND[tool];
  const sizeRange = kind ? SIZE_SCALES[kind] : { min: 1, max: 200 };
  const color = pickColor(value.color, fallback.color);
  // Steps had no size control before sizes: a stored step size is the shared default stroke
  // (4), never a badge size, so anything below the badge range means "not chosen yet".
  const storedSize =
    kind === 'step' && typeof value.size === 'number' && value.size < sizeRange.min
      ? undefined
      : value.size;
  return {
    color: tool === 'highlighter' ? normalizeMarkerColor(color) : color,
    opacity: pickNumber(value.opacity, fallback.opacity, 0.05, 1),
    size: Math.round(pickNumber(storedSize, fallback.size, sizeRange.min, sizeRange.max)),
    cornerRadius: pickNumber(value.cornerRadius, fallback.cornerRadius, 0, 100),
    arrowStyle: pickEnum(value.arrowStyle, ARROW_STYLES, fallback.arrowStyle),
    arrowHalo: pickBoolean(value.arrowHalo, fallback.arrowHalo),
    fontFamily:
      typeof value.fontFamily === 'string' && value.fontFamily.trim()
        ? value.fontFamily
        : fallback.fontFamily,
    textStyle:
      value.textStyle === undefined ? fallback.textStyle : normalizeTextStyle(value.textStyle),
    fontWeight: value.fontWeight === 'bold' ? 'bold' : 'normal',
    textAlign: pickEnum(value.textAlign, TEXT_ALIGNS, fallback.textAlign),
    highlighterMode: normalizeHighlighterToolMode(value.highlighterMode, fallback.highlighterMode),
    markerTone: pickEnum(value.markerTone, MARKER_TONES, fallback.markerTone),
    blurStyle: pickEnum(value.blurStyle, BLUR_STYLES, fallback.blurStyle),
    stepStyle: pickEnum(value.stepStyle, STEP_STYLES, fallback.stepStyle),
    stepLabel: pickBoolean(value.stepLabel, fallback.stepLabel),
    dimOpacity: pickNumber(value.dimOpacity, fallback.dimOpacity, 0.3, 0.8),
    spotlightEffect: pickEnum(value.spotlightEffect, SPOTLIGHT_EFFECTS, fallback.spotlightEffect),
    shapeFill: pickEnum(value.shapeFill, SHAPE_FILLS, fallback.shapeFill),
    magnifyZoom:
      typeof value.magnifyZoom === 'number'
        ? clampMagnifyZoom(value.magnifyZoom)
        : fallback.magnifyZoom,
    magnifyFrame: pickEnum(value.magnifyFrame, MAGNIFY_FRAMES, fallback.magnifyFrame),
    magnifyConnector: pickBoolean(value.magnifyConnector, fallback.magnifyConnector),
  };
};

/**
 * Reads stored tool styles. Before styles were per tool the editor kept one shared style in
 * memory and never stored it, so a record without `toolStyles` starts from the defaults. Fields
 * stored by older builds are mapped to their current meaning (Shadow text is Halo, the box
 * highlighter default is Line). Unknown tools and invalid fields fall back field by field.
 */
export const normalizeToolStyles = (value: unknown): ToolStyles => {
  const source = isRecord(value) ? value : {};
  const styles = Object.fromEntries(
    STYLED_TOOLS.map((tool) => [tool, normalizeToolStyle(tool, source[tool])])
  ) as ToolStyles;
  // Rectangle and ellipse were separate tools before the Shape tool: the rectangle's look
  // becomes the whole family's, so the variants agree from the first switch.
  const family = pickFamilyFields(styles.rect);
  for (const tool of SHAPE_TOOL_FAMILY) {
    if (tool !== 'rect') styles[tool] = normalizeToolStyle(tool, { ...styles[tool], ...family });
  }
  return styles;
};

/**
 * Changes one tool's defaults. A Shape tool variant passes the shared fields (colour, size,
 * opacity, fill) on to the other variants.
 */
export const mergeToolStyle = (
  styles: ToolStyles,
  tool: StyledTool,
  patch: Partial<ToolStyle>
): ToolStyles => {
  const next = { ...styles, [tool]: normalizeToolStyle(tool, { ...styles[tool], ...patch }) };
  if (!isShapeFamilyTool(tool)) return next;
  const shared = pickFamilyFields(patch);
  if (!Object.keys(shared).length) return next;
  for (const member of SHAPE_TOOL_FAMILY) {
    if (member !== tool)
      next[member] = normalizeToolStyle(member, { ...styles[member], ...shared });
  }
  return next;
};

/* ---------- Shapes ---------- */

/**
 * The tool whose controls style a shape, or null for a shape no tool styles. Today a shape's
 * type is the tool's id; this is the one place to map them if they ever differ.
 */
export const getShapeStyleTool = (shape: AnnotationShape): StyledTool | null =>
  isStyledTool(shape.type) ? shape.type : null;

export const getHighlighterMode = (shape: HighlighterShape): HighlighterMode =>
  normalizeHighlighterMode(shape.mode, shape);

/** The style values a shape carries, in 1x units. Fields the shape doesn't have are left out. */
export const styleFromShape = (
  shape: AnnotationShape,
  resolutionScale: number
): Partial<ToolStyle> => {
  const opacity = typeof shape.opacity === 'number' ? { opacity: shape.opacity } : {};
  switch (shape.type) {
    case 'rect':
      return {
        color: shape.stroke,
        size: toControlSize(shape.strokeWidth, resolutionScale),
        shapeFill: shape.fill ?? 'none',
        cornerRadius: shape.cornerRadius ?? 0,
        ...opacity,
      };
    case 'circle':
      return {
        color: shape.stroke,
        size: toControlSize(shape.strokeWidth, resolutionScale),
        shapeFill: shape.fill ?? 'none',
        ...opacity,
      };
    case 'line':
    case 'pen':
      return {
        color: shape.stroke,
        size: toControlSize(shape.strokeWidth, resolutionScale),
        ...opacity,
      };
    case 'arrow':
      return {
        color: shape.stroke,
        size: toControlSize(shape.strokeWidth, resolutionScale),
        ...(shape.arrowStyle ? { arrowStyle: shape.arrowStyle } : {}),
        arrowHalo: Boolean(shape.halo),
        ...opacity,
      };
    case 'text':
      return {
        color: shape.fill,
        size: toControlSize(shape.fontSize, resolutionScale),
        fontFamily: shape.fontFamily || BASE_STYLE.fontFamily,
        textStyle: normalizeTextStyle(shape.style),
        fontWeight: shape.fontWeight === 'bold' ? 'bold' : 'normal',
        textAlign: shape.align ?? 'left',
        ...opacity,
      };
    case 'highlighter': {
      const mode = getHighlighterMode(shape);
      return {
        highlighterMode: mode,
        ...(shape.color ? { color: shape.color } : {}),
        markerTone: shape.blend === 'lighten' ? 'dark' : 'light',
        ...(mode === 'freehand' && typeof shape.strokeWidth === 'number'
          ? { size: toControlSize(shape.strokeWidth, resolutionScale) }
          : {}),
      };
    }
    case 'blur':
      return {
        blurStyle: shape.style === 'pixelate' ? 'pixelate' : 'gaussian',
        size: toControlSize(shape.blurRadius, resolutionScale),
      };
    case 'callout':
      return {
        color: shape.fill,
        stepStyle: shape.stepStyle ?? 'solid',
        size: toControlSize(shape.radius, resolutionScale),
        ...opacity,
      };
    case 'magnify':
      return {
        color: shape.stroke,
        size: toControlSize(shape.strokeWidth, resolutionScale),
        magnifyZoom: shape.zoom,
        magnifyFrame: shape.frame,
        magnifyConnector: shape.connector,
      };
    case 'cover':
      return { color: shape.fill, cornerRadius: shape.cornerRadius ?? 0 };
    case 'spotlight':
      return {
        cornerRadius: shape.cornerRadius ?? 20,
        dimOpacity: shape.dimOpacity ?? DEFAULT_SPOTLIGHT_DIM_OPACITY,
        spotlightEffect: shape.effect ?? 'dim',
      };
    default:
      return {};
  }
};

/** A shape's full style: the tool's defaults with the shape's own values on top. */
export const resolveShapeStyle = (
  shape: AnnotationShape,
  styles: ToolStyles,
  resolutionScale: number
): ToolStyle => {
  const tool = getShapeStyleTool(shape);
  return { ...(tool ? styles[tool] : BASE_STYLE), ...styleFromShape(shape, resolutionScale) };
};

/** A shape's fill field for a fill choice: None is no field (undefined clears it). */
const toShapeFill = (value: ToolStyle['shapeFill']): ShapeFill | undefined =>
  value === 'none' ? undefined : value;

/**
 * The shape update for a style change made while the shape is selected, or null when the
 * change doesn't apply to it. Sizes convert from 1x units to the shape's image pixels.
 */
export const shapeUpdateFromStyle = (
  shape: AnnotationShape,
  patch: Partial<ToolStyle>,
  resolutionScale: number,
  _current: ToolStyle
): Partial<AnnotationShape> | null => {
  const updates: Record<string, unknown> = {};
  const stored = (value: number) => toStoredSize(value, resolutionScale);
  const { color, opacity, size, cornerRadius } = patch;

  switch (shape.type) {
    case 'rect':
      if (color !== undefined) updates.stroke = color;
      if (size !== undefined) updates.strokeWidth = stored(size);
      if (patch.shapeFill !== undefined) updates.fill = toShapeFill(patch.shapeFill);
      if (cornerRadius !== undefined) updates.cornerRadius = cornerRadius;
      if (opacity !== undefined) updates.opacity = opacity;
      break;
    case 'circle':
      if (color !== undefined) updates.stroke = color;
      if (size !== undefined) updates.strokeWidth = stored(size);
      if (patch.shapeFill !== undefined) updates.fill = toShapeFill(patch.shapeFill);
      if (opacity !== undefined) updates.opacity = opacity;
      break;
    case 'line':
    case 'pen':
      if (color !== undefined) updates.stroke = color;
      if (size !== undefined) updates.strokeWidth = stored(size);
      if (opacity !== undefined) updates.opacity = opacity;
      break;
    case 'arrow':
      if (color !== undefined) updates.stroke = color;
      if (size !== undefined) updates.strokeWidth = stored(size);
      if (patch.arrowStyle !== undefined) updates.arrowStyle = patch.arrowStyle;
      if (patch.arrowHalo !== undefined) updates.halo = patch.arrowHalo;
      if (opacity !== undefined) updates.opacity = opacity;
      break;
    case 'text':
      if (color !== undefined) updates.fill = color;
      if (size !== undefined) updates.fontSize = stored(size);
      if (patch.fontFamily !== undefined) updates.fontFamily = patch.fontFamily;
      if (patch.textStyle !== undefined) updates.style = patch.textStyle;
      if (patch.fontWeight !== undefined) updates.fontWeight = patch.fontWeight;
      if (patch.textAlign !== undefined) updates.align = patch.textAlign;
      if (opacity !== undefined) updates.opacity = opacity;
      break;
    case 'highlighter':
      if (color !== undefined) updates.color = color;
      if (patch.markerTone === 'light') updates.blend = 'multiply';
      if (patch.markerTone === 'dark') updates.blend = 'lighten';
      if (size !== undefined && getHighlighterMode(shape) === 'freehand') {
        updates.strokeWidth = stored(size);
      }
      break;
    case 'blur':
      if (size !== undefined) updates.blurRadius = stored(size);
      if (patch.blurStyle !== undefined) updates.style = patch.blurStyle;
      break;
    case 'callout':
      if (color !== undefined) updates.fill = color;
      if (patch.stepStyle !== undefined) updates.stepStyle = patch.stepStyle;
      if (size !== undefined) updates.radius = stored(size);
      if (opacity !== undefined) updates.opacity = opacity;
      break;
    case 'magnify':
      if (color !== undefined) updates.stroke = color;
      if (size !== undefined) updates.strokeWidth = stored(size);
      if (patch.magnifyZoom !== undefined) updates.zoom = clampMagnifyZoom(patch.magnifyZoom);
      if (patch.magnifyFrame !== undefined) updates.frame = patch.magnifyFrame;
      if (patch.magnifyConnector !== undefined) updates.connector = patch.magnifyConnector;
      break;
    case 'cover':
      if (color !== undefined) updates.fill = color;
      if (cornerRadius !== undefined) updates.cornerRadius = cornerRadius;
      break;
    case 'spotlight':
      if (cornerRadius !== undefined) updates.cornerRadius = cornerRadius;
      if (patch.dimOpacity !== undefined) updates.dimOpacity = patch.dimOpacity;
      if (patch.spotlightEffect !== undefined) updates.effect = patch.spotlightEffect;
      break;
    default:
      return null;
  }

  return Object.keys(updates).length ? (updates as Partial<AnnotationShape>) : null;
};
