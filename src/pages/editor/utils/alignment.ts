// Align and distribute for a multi-selection. A group moves as one block (one unit); locked
// shapes never move and take no part. Pure: returns how far each shape moves, and applying
// the moves keeps blur and pixelate boxes on whole image pixels.
import type { AnnotationShape } from '@/types/annotation';
import { moveShape } from './editorMath';
import { getShapeBounds, unionBounds, type Bounds } from './shapeBounds';

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vmiddle' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';

export interface ShapeOffset {
  dx: number;
  dy: number;
}

/** One block that aligns and distributes as a whole: a group, or a single shape. */
export interface AlignUnit {
  ids: string[];
  bounds: Bounds;
}

/** Alignment needs two units to line up; distributing needs three to space out. */
export const MIN_ALIGN_UNITS = 2;
export const MIN_DISTRIBUTE_UNITS = 3;

/**
 * The selected shapes as units: the members of one group form one unit, any other shape its
 * own. Locked shapes are left out (they never move), and so are shapes without geometry.
 */
export const getAlignUnits = (
  shapes: readonly AnnotationShape[],
  selectedIds: Iterable<string>,
  getBounds: (shape: AnnotationShape) => Bounds | null = (shape) => getShapeBounds(shape)
): AlignUnit[] => {
  const selected = new Set(selectedIds);
  const units = new Map<string, { ids: string[]; bounds: Array<Bounds | null> }>();
  for (const shape of shapes) {
    if (!selected.has(shape.id) || shape.locked) continue;
    const bounds = getBounds(shape);
    if (!bounds) continue;
    const key = shape.groupId ? `group:${shape.groupId}` : `shape:${shape.id}`;
    const unit = units.get(key) ?? { ids: [], bounds: [] };
    unit.ids.push(shape.id);
    unit.bounds.push(bounds);
    units.set(key, unit);
  }
  return [...units.values()].flatMap((unit) => {
    const bounds = unionBounds(unit.bounds);
    return bounds ? [{ ids: unit.ids, bounds }] : [];
  });
};

const setOffset = (offsets: Map<string, ShapeOffset>, unit: AlignUnit, dx: number, dy: number) => {
  if (!dx && !dy) return;
  for (const id of unit.ids) offsets.set(id, { dx, dy });
};

/** How far each shape moves to line the units up on one edge or centre of their union. */
export const computeAlignOffsets = (
  units: readonly AlignUnit[],
  mode: AlignMode
): Map<string, ShapeOffset> => {
  const offsets = new Map<string, ShapeOffset>();
  if (units.length < MIN_ALIGN_UNITS) return offsets;
  const all = unionBounds(units.map((unit) => unit.bounds));
  if (!all) return offsets;
  for (const unit of units) {
    const b = unit.bounds;
    switch (mode) {
      case 'left':
        setOffset(offsets, unit, all.x - b.x, 0);
        break;
      case 'hcenter':
        setOffset(offsets, unit, all.x + all.width / 2 - (b.x + b.width / 2), 0);
        break;
      case 'right':
        setOffset(offsets, unit, all.x + all.width - (b.x + b.width), 0);
        break;
      case 'top':
        setOffset(offsets, unit, 0, all.y - b.y);
        break;
      case 'vmiddle':
        setOffset(offsets, unit, 0, all.y + all.height / 2 - (b.y + b.height / 2));
        break;
      case 'bottom':
        setOffset(offsets, unit, 0, all.y + all.height - (b.y + b.height));
        break;
    }
  }
  return offsets;
};

/**
 * How far each shape moves to leave equal gaps between the units along one axis. The units
 * keep their order (by their leading edge); the first stays put, and the others follow with
 * the same gap, so the last ends where the selection ended.
 */
export const computeDistributeOffsets = (
  units: readonly AlignUnit[],
  axis: DistributeAxis
): Map<string, ShapeOffset> => {
  const offsets = new Map<string, ShapeOffset>();
  if (units.length < MIN_DISTRIBUTE_UNITS) return offsets;
  const horizontal = axis === 'horizontal';
  const start = (b: Bounds) => (horizontal ? b.x : b.y);
  const size = (b: Bounds) => (horizontal ? b.width : b.height);
  const sorted = [...units].sort(
    (a, b) =>
      start(a.bounds) - start(b.bounds) ||
      start(a.bounds) + size(a.bounds) - (start(b.bounds) + size(b.bounds))
  );
  const first = start(sorted[0].bounds);
  const end = Math.max(...sorted.map((unit) => start(unit.bounds) + size(unit.bounds)));
  const totalSize = sorted.reduce((sum, unit) => sum + size(unit.bounds), 0);
  const gap = (end - first - totalSize) / (sorted.length - 1);
  let cursor = first;
  for (const unit of sorted) {
    const delta = cursor - start(unit.bounds);
    setOffset(offsets, unit, horizontal ? delta : 0, horizontal ? 0 : delta);
    cursor += size(unit.bounds) + gap;
  }
  return offsets;
};

/** The shapes with the offsets applied; the same array when nothing moves. */
export const applyShapeOffsets = (
  shapes: AnnotationShape[],
  offsets: ReadonlyMap<string, ShapeOffset>
): AnnotationShape[] => {
  if (!offsets.size) return shapes;
  let changed = false;
  const next = shapes.map((shape) => {
    const offset = offsets.get(shape.id);
    if (!offset || shape.locked || (!offset.dx && !offset.dy)) return shape;
    changed = true;
    return moveShape(shape, offset.dx, offset.dy);
  });
  return changed ? next : shapes;
};
