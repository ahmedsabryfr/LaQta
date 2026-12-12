// Domain types for the annotation editor: tools, shapes, crop, image payloads and snapshots.
// Shared by the editor components, hooks and utils; component prop types live beside the components.

// Tool types
export type AnnotationTool =
  | 'select'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'text'
  | 'pen'
  | 'highlighter'
  | 'blur'
  | 'callout'
  | 'crop'
  | 'cover'
  | 'spotlight'
  | 'line'
  | 'magnify';

/**
 * Line fits a band to the text line under the drag, Underline a thin bar under it, Box is the
 * dragged rectangle and Freehand a flat-ended marker stroke.
 */
export type HighlighterMode = 'line' | 'underline' | 'box' | 'freehand';
/** Modes stored before the highlighter redesign: 'rect' is now Box, 'chisel' Freehand. */
export type LegacyHighlighterMode = 'rect' | 'chisel';
/** How a highlight blends with the image: multiply on light pages, lighten on dark UIs. */
export type HighlighterBlend = 'multiply' | 'lighten';
/** The tool's marker choice; Auto picks light or dark from the brightness under the stroke. */
export type MarkerTone = 'auto' | 'light' | 'dark';
/** 'straight' is the filled, tapered arrow (curvable); 'sketched' is the hand-drawn one. */
export type ArrowStyle = 'straight' | 'sketched';
export type BlurStyle = 'gaussian' | 'pixelate';
export type TextStyleMode = 'plain' | 'halo' | 'label' | 'note' | 'key';
/** Text styles stored before the presets: Shadow and Outline are now Halo, Plate is Label. */
export type LegacyTextStyleMode = 'shadow' | 'outline' | 'plate';
export type TextAlign = 'left' | 'center' | 'right';
export type TextWeight = 'normal' | 'bold';
export type StepStyle = 'solid' | 'ring';
/** What a spotlight does to the image outside its holes. */
export type SpotlightEffect = 'dim' | 'blur' | 'both';
/** A rectangle or ellipse filled with its stroke colour: a light tint or solid. None when absent. */
export type ShapeFill = 'tint' | 'solid';
/** The Magnify loupe's frame: a circle, or a square with rounded corners. */
export type MagnifyFrame = 'circle' | 'rounded';
export type CropAspect = 'free' | 'original' | '1:1' | '16:9';
export type MultiImageLayout = 'vertical-stack' | 'grid-2' | 'auto-grid' | 'before-after' | 'hero';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Base shape interface
export interface BaseShape {
  id: string;
  type: string;
  opacity?: number;
  /** A name given in the Layers panel; without one the panel derives a label from the shape. */
  name?: string;
  /** Hidden shapes are kept but never drawn or exported. */
  hidden?: boolean;
  /** Locked shapes are drawn but can't be picked, moved or resized on the canvas. */
  locked?: boolean;
  /** Shapes sharing a group id select and move together. Groups are flat (never nested). */
  groupId?: string;
  /** The group's name from the Layers panel, kept on every member of the group. */
  groupName?: string;
}

// Specific shape types
export interface RectShape extends BaseShape {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  stroke: string;
  strokeWidth: number;
  cornerRadius?: number; // 0–100 percentage
  fill?: ShapeFill;
}

/** A circle, or an ellipse when `radiusY` is set (then `radius` is the horizontal radius). */
export interface CircleShape extends BaseShape {
  type: 'circle';
  /** The centre. */
  x: number;
  y: number;
  radius: number;
  /** Vertical radius of an ellipse; absent on a circle (shapes drawn before ellipses too). */
  radiusY?: number;
  stroke: string;
  strokeWidth: number;
  fill?: ShapeFill;
}

/** A straight line from (x1, y1) to (x2, y2). */
export interface LineShape extends BaseShape {
  type: 'line';
  points: number[];
  stroke: string;
  strokeWidth: number;
}

/**
 * A loupe: the source region around (sourceX, sourceY) shown `zoom` times larger in a frame
 * centred on (x, y), with an optional connector between them. Geometry in magnifyGeometry.ts.
 */
export interface MagnifyShape extends BaseShape {
  type: 'magnify';
  x: number;
  y: number;
  /** Half the loupe's size; the source region is radius / zoom on each side of its centre. */
  radius: number;
  sourceX: number;
  sourceY: number;
  zoom: number;
  frame: MagnifyFrame;
  /** Border colour and width, also used by the source ring and the connector. */
  stroke: string;
  strokeWidth: number;
  connector: boolean;
}

export interface ArrowShape extends BaseShape {
  type: 'arrow';
  points: number[];
  controlPoint: { x: number; y: number } | null;
  stroke: string;
  strokeWidth: number;
  /** Head size used by the sketched style; the straight style sizes its head from the stroke. */
  pointerSize: number;
  arrowStyle?: ArrowStyle;
  /** A contrasting outline so the arrow reads on busy backgrounds. */
  halo?: boolean;
}

export interface TextShape extends BaseShape {
  type: 'text';
  x: number;
  y: number;
  text: string;
  fill: string;
  fontSize: number;
  fontFamily: string;
  rotation?: number;
  autoWidth?: boolean;
  width?: number | null;
  height?: number | null;
  /** Preset look. Shapes without it predate the presets and read as Halo (they were Shadow). */
  style?: TextStyleMode;
  fontWeight?: TextWeight;
  align?: TextAlign;
  /** The step this text labels; a connector joins them while both exist. */
  stepId?: string;
}

export interface PenShape extends BaseShape {
  type: 'pen';
  points: number[];
  stroke: string;
  strokeWidth: number;
  lineCap?: string;
  lineJoin?: string;
}

/**
 * A highlight is painted as an opaque marker colour blended into the image (see
 * HighlightOverlay), so overlapping strokes of one colour never darken and text stays readable.
 */
export interface HighlighterShape extends BaseShape {
  type: 'highlighter';
  mode: HighlighterMode;
  /** The marker colour; dark-UI highlights draw a deep shade of it with the lighten blend. */
  color: string;
  blend: HighlighterBlend;
  // Freehand
  points?: number[];
  strokeWidth?: number;
  // Line, underline and box
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface BlurShape extends BaseShape {
  type: 'blur';
  x: number;
  y: number;
  width: number;
  height: number;
  blurRadius: number;
  /** Defaults to 'gaussian' for shapes created before this field existed. */
  style?: BlurStyle;
}

export interface CalloutShape extends BaseShape {
  type: 'callout';
  x: number;
  y: number;
  number: number;
  fill: string;
  radius: number;
  stepStyle?: StepStyle;
}

export interface CoverShape extends BaseShape {
  type: 'cover';
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  cornerRadius?: number;
}

export interface SpotlightShape extends BaseShape {
  type: 'spotlight';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Opacity of the dim overlay surrounding the hole (0–1). */
  dimOpacity?: number;
  /** Dim (the default), blur, or both outside the hole. */
  effect?: SpotlightEffect;
  cornerRadius?: number; // 0–100 percentage
}

export type AnnotationShape =
  | RectShape
  | CircleShape
  | ArrowShape
  | TextShape
  | PenShape
  | HighlighterShape
  | BlurShape
  | CalloutShape
  | CoverShape
  | SpotlightShape
  | LineShape
  | MagnifyShape;

export type ColorSamplerMode = 'idle' | 'sampling';

export interface SampledImageColor {
  hex: string;
  red: number;
  green: number;
  blue: number;
  alpha: number;
  imageX: number;
  imageY: number;
}

export interface ColorSamplerPreview extends SampledImageColor {
  clientX: number;
  clientY: number;
  pixels: ImageData;
}

// Image payload from storage
export interface ImagePayload {
  base64?: string;
  mime: string;
  filename?: string;
  width?: number;
  height?: number;
  captureScale?: number;
  /**
   * Image pixels per CSS pixel of the loaded image (device pixel ratio x quality scale).
   * Frames size their decoration from it; absent or 1 for images without capture metadata.
   */
  pixelDensity?: number;
  pageTitle?: string;
  domain?: string;
  url?: string;
  composition?: MultiImageCompositionMetadata;
  /**
   * Width of the image the session was first opened with. Set on a restored session, whose
   * image may be a crop, so annotations keep the size they had before the reload.
   */
  sourceWidth?: number;
}

export interface MultiImageItem {
  id: string;
  objectUrl: string;
  previewUrl: string;
  filename?: string;
  mime: string;
  width: number;
  height: number;
  source: 'file' | 'clipboard' | 'capture';
}

export interface MultiImageCompositionSettings {
  layout: MultiImageLayout;
  numberingEnabled: boolean;
  gap: number;
  padding: number;
  background: string;
  cardRadius: number;
  cardShadow: boolean;
  targetWidth: number;
}

export interface MultiImageCompositionMetadata {
  itemCount: number;
  layout: MultiImageLayout;
  numberingEnabled: boolean;
  /** Physical pixels per logical layout pixel. */
  renderScale?: number;
  /** Source-preserving scale requested before the memory safety cap. */
  desiredRenderScale?: number;
  /** Largest scale permitted by the composed-image pixel ceiling. */
  maxSafeRenderScale?: number;
  /** Largest scale permitted by the browser's canvas side-length ceiling. */
  maxDimensionRenderScale?: number;
  wasDownscaledForPixelLimit?: boolean;
  wasDownscaledForDimensionLimit?: boolean;
  wasDownscaled?: boolean;
}

export interface ImageSnapshot {
  objectUrl: string | null;
  previewUrl: string | null;
  imageSize: ImageSize;
  revokeUrls: boolean;
}

// Snapping guide
export interface SnapGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
}

// Drawing start reference
export interface DrawStart {
  x: number;
  y: number;
  id: string;
  type: AnnotationTool;
  mode?: HighlighterMode;
  shape?: AnnotationShape;
  /** The press point in stage pixels. */
  press?: { x: number; y: number };
}

// Image size
export interface ImageSize {
  width: number;
  height: number;
}
