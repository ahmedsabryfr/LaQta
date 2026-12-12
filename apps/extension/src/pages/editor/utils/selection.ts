// The selection model's pure rules: which shapes the canvas can pick, how a click on a grouped
// shape grows to its group, the marquee hit test, and delete and duplicate for several shapes.
import type { AnnotationShape } from '@/types/annotation';
import { getPaintGroup } from '../stage/stageLayers';
import { moveShape } from './editorMath';
import { pruneSingletonGroups } from './layerOrder';
import { boundsIntersect, getShapeBounds, type Bounds } from './shapeBounds';
import { getStepLabelIds } from './stepNumber';

/** How far a duplicate lands from its original, in image pixels. */
export const DUPLICATE_OFFSET = 12;

/** Hidden and locked shapes can only be picked from the Layers panel, never on the canvas. */
export const isCanvasSelectable = (shape: AnnotationShape) => !shape.hidden && !shape.locked;

/** True when both lists hold the same ids in the same order. */
export const isSameSelection = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/** The ids plus every other member of their groups, in stacking order. */
export const expandSelectionByGroup = (
  shapes: readonly AnnotationShape[],
  ids: Iterable<string>
): string[] => {
  const wanted = new Set(ids);
  const groups = new Set(
    shapes.filter((shape) => wanted.has(shape.id) && shape.groupId).map((shape) => shape.groupId)
  );
  return shapes
    .filter((shape) => wanted.has(shape.id) || (shape.groupId && groups.has(shape.groupId)))
    .map((shape) => shape.id);
};

/**
 * Shift-click: takes the ids out when they are all selected already, otherwise adds them.
 * Keeps the existing order and appends what is new.
 */
export const toggleSelection = (current: readonly string[], ids: readonly string[]): string[] => {
  if (!ids.length) return [...current];
  const remove = ids.every((id) => current.includes(id));
  if (remove) return current.filter((id) => !ids.includes(id));
  return [...current, ...ids.filter((id) => !current.includes(id))];
};

/** Ctrl/Cmd+A: every shape the canvas could pick. */
export const getSelectAllIds = (shapes: readonly AnnotationShape[]): string[] =>
  shapes.filter(isCanvasSelectable).map((shape) => shape.id);

/** The shapes a marquee touches, grown to their groups. Hidden and locked shapes are skipped. */
export const getShapesInRect = (
  shapes: readonly AnnotationShape[],
  rect: Bounds,
  getBounds: (shape: AnnotationShape) => Bounds | null = (shape) => getShapeBounds(shape)
): string[] => {
  const hits = shapes
    .filter((shape) => {
      if (!isCanvasSelectable(shape)) return false;
      const bounds = getBounds(shape);
      return Boolean(bounds && boundsIntersect(bounds, rect));
    })
    .map((shape) => shape.id);
  // A group member that is locked or hidden stays out even when its group is picked.
  const selectable = new Set(shapes.filter(isCanvasSelectable).map((shape) => shape.id));
  return expandSelectionByGroup(shapes, hits).filter((id) => selectable.has(id));
};

/** The shapes without the given ones; a step takes its labels with it. */
export const removeShapes = (
  shapes: AnnotationShape[],
  ids: Iterable<string>
): AnnotationShape[] => {
  const removed = new Set(ids);
  for (const labelId of getStepLabelIds(shapes, removed)) removed.add(labelId);
  return pruneSingletonGroups(shapes.filter((shape) => !removed.has(shape.id)));
};

/**
 * Copies of the selected shapes, offset by DUPLICATE_OFFSET. The copies of a group form a new
 * group of their own, and a copied step label points at the copied step. In each paint group the
 * copies go just above the topmost original, so a duplicated group stays together.
 */
export const duplicateShapes = (
  shapes: AnnotationShape[],
  selectedIds: Iterable<string>,
  createId: () => string,
  offset = DUPLICATE_OFFSET
): { shapes: AnnotationShape[]; ids: string[] } => {
  const selected = new Set(selectedIds);
  const sources = shapes.filter((shape) => selected.has(shape.id));
  if (!sources.length) return { shapes, ids: [] };

  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();
  for (const source of sources) {
    idMap.set(source.id, createId());
    if (source.groupId && !groupMap.has(source.groupId)) {
      groupMap.set(source.groupId, createId());
    }
  }

  const clones = sources.map((source) => {
    const clone = moveShape({ ...source, id: idMap.get(source.id)! }, offset, offset);
    if (source.groupId) clone.groupId = groupMap.get(source.groupId);
    if (clone.type === 'text' && clone.stepId && idMap.has(clone.stepId)) {
      clone.stepId = idMap.get(clone.stepId);
    }
    return clone;
  });

  // Insert after the topmost original of each paint group, highest position first so earlier
  // positions stay valid.
  const insertAfter = new Map<number, AnnotationShape[]>();
  for (const clone of clones) {
    const group = getPaintGroup(clone);
    let top = -1;
    shapes.forEach((shape, index) => {
      if (selected.has(shape.id) && getPaintGroup(shape) === group) top = index;
    });
    const list = insertAfter.get(top) ?? [];
    list.push(clone);
    insertAfter.set(top, list);
  }
  const next = [...shapes];
  [...insertAfter.keys()]
    .sort((a, b) => b - a)
    .forEach((index) => next.splice(index + 1, 0, ...insertAfter.get(index)!));

  return { shapes: next, ids: clones.map((clone) => clone.id) };
};
