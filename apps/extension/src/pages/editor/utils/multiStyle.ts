// Styling several selected shapes at once: the controls they all share, which of them differ
// between the shapes (shown as mixed), and the one update that restyles them all.
import type { AnnotationShape } from '@/types/annotation';
import {
  TOOL_SIZE_KIND,
  getShapeStyleTool,
  getVisibleStyleFields,
  resolveShapeStyle,
  shapeUpdateFromStyle,
  type StyleField,
  type StyledTool,
  type ToolStyle,
  type ToolStyles,
} from './toolStyles';

export interface SharedStyle {
  /** The first styled shape's tool; its style is what the controls show. */
  tool: StyledTool;
  style: ToolStyle;
  /** Controls every selected shape has, in the first shape's order. */
  fields: StyleField[];
  /** Shared controls whose value differs between the shapes. */
  mixed: StyleField[];
}

/**
 * The style controls several shapes share. Size only counts when every shape measures size in
 * the same unit (a stroke and a font size are not the same control). Null when no shape is
 * styled by a tool.
 */
export const getSharedStyle = (
  shapes: readonly AnnotationShape[],
  styles: ToolStyles,
  resolutionScale: number
): SharedStyle | null => {
  const entries = shapes.flatMap((shape) => {
    const tool = getShapeStyleTool(shape);
    if (!tool) return [];
    const style = resolveShapeStyle(shape, styles, resolutionScale);
    return [{ tool, style, fields: getVisibleStyleFields(tool, style, 'shape') }];
  });
  if (!entries.length) return null;

  const [first] = entries;
  const sizeKinds = new Set(entries.map((entry) => TOOL_SIZE_KIND[entry.tool]));
  const fields = first.fields.filter((field) => {
    if (!entries.every((entry) => entry.fields.includes(field))) return false;
    if (field === 'size') return sizeKinds.size === 1 && !sizeKinds.has(undefined);
    return true;
  });
  const mixed = fields.filter((field) =>
    entries.some((entry) => entry.style[field] !== first.style[field])
  );
  return { tool: first.tool, style: first.style, fields, mixed };
};

/**
 * The shapes with one style change applied to every selected shape it fits; the same array
 * when it changes nothing.
 */
export const applyStyleToShapes = (
  shapes: AnnotationShape[],
  selectedIds: Iterable<string>,
  patch: Partial<ToolStyle>,
  styles: ToolStyles,
  resolutionScale: number
): AnnotationShape[] => {
  const selected = new Set(selectedIds);
  let changed = false;
  const next = shapes.map((shape) => {
    if (!selected.has(shape.id)) return shape;
    const current = resolveShapeStyle(shape, styles, resolutionScale);
    const updates = shapeUpdateFromStyle(shape, patch, resolutionScale, current);
    if (!updates) return shape;
    changed = true;
    return { ...shape, ...updates } as AnnotationShape;
  });
  return changed ? next : shapes;
};
