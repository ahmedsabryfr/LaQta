// Stacking order within paint groups. The stage paints highlights, then redactions, then the
// spotlight dim, then everything else (see stage/stageLayers.ts), whatever the array order. So
// every reorder here moves shapes only among the shapes of their own paint group, writing them
// back into the array slots that group already held: the other groups never move.
import type { AnnotationShape } from '@/types/annotation';
import { getPaintGroup, type PaintGroup } from '../stage/stageLayers';

export type ReorderMode = 'forward' | 'backward' | 'front' | 'back';
export type DropPlacement = 'above' | 'below';

/** True when both lists hold the same shapes in the same order. */
export const isSameOrder = (a: readonly AnnotationShape[], b: readonly AnnotationShape[]) =>
  a.length === b.length && a.every((shape, index) => shape.id === b[index].id);

/** The array positions each paint group occupies, back to front. */
const getGroupSlots = (shapes: readonly AnnotationShape[]) => {
  const slots = new Map<PaintGroup, number[]>();
  shapes.forEach((shape, index) => {
    const group = getPaintGroup(shape);
    const list = slots.get(group) ?? [];
    list.push(index);
    slots.set(group, list);
  });
  return slots;
};

/**
 * Rebuilds the array with each paint group reordered by `reorder`, which gets that group's
 * shapes back to front and returns them in their new order. Each group keeps its slots.
 */
const reorderEachGroup = (
  shapes: AnnotationShape[],
  reorder: (group: PaintGroup, members: AnnotationShape[]) => AnnotationShape[]
): AnnotationShape[] => {
  const next = [...shapes];
  for (const [group, slots] of getGroupSlots(shapes)) {
    const members = slots.map((index) => shapes[index]);
    const reordered = reorder(group, members);
    slots.forEach((slot, position) => {
      next[slot] = reordered[position];
    });
  }
  return isSameOrder(shapes, next) ? shapes : next;
};

interface StackUnit {
  shapes: AnnotationShape[];
  selected: boolean;
}

/**
 * Neighbouring shapes of one group with the same selection state step as one unit, so a press
 * moves the selection past a whole group rather than into the middle of it.
 */
const toUnits = (members: AnnotationShape[], selected: ReadonlySet<string>): StackUnit[] => {
  const units: StackUnit[] = [];
  for (const shape of members) {
    const isSelected = selected.has(shape.id);
    const last = units[units.length - 1];
    const lastShape = last?.shapes[last.shapes.length - 1];
    if (
      last &&
      last.selected === isSelected &&
      shape.groupId &&
      lastShape?.groupId === shape.groupId
    ) {
      last.shapes.push(shape);
    } else {
      units.push({ shapes: [shape], selected: isSelected });
    }
  }
  return units;
};

const stepUnits = (units: StackUnit[], mode: 'forward' | 'backward') => {
  const next = [...units];
  if (mode === 'forward') {
    for (let i = next.length - 2; i >= 0; i -= 1) {
      if (next[i].selected && !next[i + 1].selected) {
        [next[i], next[i + 1]] = [next[i + 1], next[i]];
      }
    }
  } else {
    for (let i = 1; i < next.length; i += 1) {
      if (next[i].selected && !next[i - 1].selected) {
        [next[i], next[i - 1]] = [next[i - 1], next[i]];
      }
    }
  }
  return next;
};

/**
 * Moves the selected shapes one step forward or backward, or to the front or back, within each
 * of their paint groups. Selected shapes keep their order among themselves. Returns the same
 * array when nothing moves.
 */
export const reorderSelection = (
  shapes: AnnotationShape[],
  selectedIds: Iterable<string>,
  mode: ReorderMode
): AnnotationShape[] => {
  const selected = new Set(selectedIds);
  if (!selected.size) return shapes;
  return reorderEachGroup(shapes, (_group, members) => {
    if (!members.some((shape) => selected.has(shape.id))) return members;
    if (mode === 'front' || mode === 'back') {
      const picked = members.filter((shape) => selected.has(shape.id));
      const rest = members.filter((shape) => !selected.has(shape.id));
      return mode === 'front' ? [...rest, ...picked] : [...picked, ...rest];
    }
    return stepUnits(toUnits(members, selected), mode).flatMap((unit) => unit.shapes);
  });
};

/** The shape outside any group: no group id, no group name. */
export const withoutGroup = (shape: AnnotationShape): AnnotationShape => {
  const { groupId: _groupId, groupName: _groupName, ...rest } = shape;
  return rest as AnnotationShape;
};

/** Removes group ids that only one shape still carries. */
export const pruneSingletonGroups = (shapes: AnnotationShape[]): AnnotationShape[] => {
  const counts = new Map<string, number>();
  for (const shape of shapes) {
    if (shape.groupId) counts.set(shape.groupId, (counts.get(shape.groupId) ?? 0) + 1);
  }
  let changed = false;
  const next = shapes.map((shape) => {
    if (!shape.groupId || (counts.get(shape.groupId) ?? 0) > 1) return shape;
    changed = true;
    return withoutGroup(shape);
  });
  return changed ? next : shapes;
};

/**
 * Puts the selected shapes in one new group. Groups are flat: a shape leaves any group it was
 * in. Within each paint group the members become neighbours at the topmost member's place,
 * keeping their order; nothing leaves its paint group.
 */
export const groupShapes = (
  shapes: AnnotationShape[],
  selectedIds: Iterable<string>,
  groupId: string
): AnnotationShape[] => {
  const selected = new Set(selectedIds);
  const grouped = shapes.map((shape) =>
    selected.has(shape.id) ? { ...withoutGroup(shape), groupId } : shape
  );
  const ordered = reorderEachGroup(grouped, (_group, members) => {
    const top = members.reduce((last, shape, index) => (selected.has(shape.id) ? index : last), -1);
    if (top === -1) return members;
    const picked = members.filter((shape) => selected.has(shape.id));
    const below = members.filter((shape, index) => index < top && !selected.has(shape.id));
    const above = members.filter((shape, index) => index > top && !selected.has(shape.id));
    return [...below, ...picked, ...above];
  });
  return pruneSingletonGroups(ordered);
};

/** Dissolves every group a selected shape belongs to, members not selected included. */
export const ungroupShapes = (
  shapes: AnnotationShape[],
  selectedIds: Iterable<string>
): AnnotationShape[] => {
  const selected = new Set(selectedIds);
  const groups = new Set(
    shapes.filter((shape) => selected.has(shape.id) && shape.groupId).map((shape) => shape.groupId)
  );
  if (!groups.size) return shapes;
  return shapes.map((shape) => {
    if (!shape.groupId || !groups.has(shape.groupId)) return shape;
    return withoutGroup(shape);
  });
};

/**
 * Moves shapes to just above (in front of) or below (behind) the target shapes, as the Layers
 * panel's drag and drop does. Every moving and target shape must be in one paint group; a drop
 * across groups returns null (it could not change what is painted over what). The moving
 * shapes keep their order. Returns the same array when nothing moves.
 */
export const moveLayers = (
  shapes: AnnotationShape[],
  movingIds: readonly string[],
  targetIds: readonly string[],
  placement: DropPlacement
): AnnotationShape[] | null => {
  const moving = new Set(movingIds);
  const targets = new Set(targetIds.filter((id) => !moving.has(id)));
  const involved = shapes.filter((shape) => moving.has(shape.id) || targets.has(shape.id));
  if (!moving.size || !targets.size || !involved.length) return null;
  const group = getPaintGroup(involved[0]);
  if (involved.some((shape) => getPaintGroup(shape) !== group)) return null;
  if (involved.filter((shape) => moving.has(shape.id)).length !== moving.size) return null;

  return reorderEachGroup(shapes, (memberGroup, members) => {
    if (memberGroup !== group) return members;
    const picked = members.filter((shape) => moving.has(shape.id));
    const rest = members.filter((shape) => !moving.has(shape.id));
    const targetPositions = rest
      .map((shape, index) => (targets.has(shape.id) ? index : -1))
      .filter((index) => index !== -1);
    const insertAt =
      placement === 'above' ? Math.max(...targetPositions) + 1 : Math.min(...targetPositions);
    return [...rest.slice(0, insertAt), ...picked, ...rest.slice(insertAt)];
  });
};
