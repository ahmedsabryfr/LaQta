// What the Layers panel lists: sections in true paint order, frontmost first, with groups shown
// as one row at their topmost member, and the label each row shows. Pure, so it can be tested.
import type { AnnotationShape } from '@/types/annotation';
import { getPaintGroup, type PaintGroup } from '../stage/stageLayers';

/** Sections from the front of the picture to the back; the image sits under all of them. */
export const LAYER_SECTION_ORDER: readonly PaintGroup[] = [
  'annotation',
  'spotlight',
  'redaction',
  'highlight',
];

export const LAYER_SECTION_LABELS: Record<PaintGroup, string> = {
  annotation: 'Annotations',
  spotlight: 'Spotlight',
  redaction: 'Redactions',
  highlight: 'Highlights',
};

const LABEL_TEXT_LENGTH = 24;

const SHAPE_LABELS: Record<string, string> = {
  rect: 'Rectangle',
  circle: 'Ellipse',
  arrow: 'Arrow',
  line: 'Line',
  magnify: 'Magnifier',
  pen: 'Pen',
  highlighter: 'Highlight',
  cover: 'Cover',
  spotlight: 'Spotlight',
};

const truncate = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/** The label a shape gets when it has no name of its own. */
export const getDerivedLayerLabel = (shape: AnnotationShape): string => {
  switch (shape.type) {
    case 'text': {
      const text = shape.text.replace(/\s+/g, ' ').trim();
      return text ? `Text “${truncate(text, LABEL_TEXT_LENGTH)}”` : 'Text';
    }
    case 'callout':
      return `Step ${shape.number}`;
    case 'blur':
      return shape.style === 'pixelate' ? 'Pixelate' : 'Blur';
    default: {
      const label = SHAPE_LABELS[shape.type];
      if (label) return label;
      const type = String(shape.type);
      return type.charAt(0).toUpperCase() + type.slice(1);
    }
  }
};

/** The row label: the name given in the panel, or the derived one. */
export const getLayerLabel = (shape: AnnotationShape): string =>
  shape.name?.trim() || getDerivedLayerLabel(shape);

/** The name to store after a rename: an empty name clears it back to the derived label. */
export const normalizeLayerName = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

export type LayerRow =
  | { kind: 'shape'; shape: AnnotationShape }
  | {
      kind: 'group';
      groupId: string;
      /** This section's members of the group, frontmost first. */
      members: AnnotationShape[];
    };

export interface LayerSection {
  id: PaintGroup;
  label: string;
  rows: LayerRow[];
}

/**
 * The panel's sections, frontmost first; empty sections are left out. A group with two or more
 * shapes shows as one row placed at its topmost member. A group whose members sit in different
 * paint groups gets a row in each of those sections, holding that section's members, because a
 * shape can never leave its paint group.
 */
export const getLayerSections = (shapes: readonly AnnotationShape[]): LayerSection[] => {
  const groupSizes = new Map<string, number>();
  for (const shape of shapes) {
    if (shape.groupId) groupSizes.set(shape.groupId, (groupSizes.get(shape.groupId) ?? 0) + 1);
  }
  const isGrouped = (shape: AnnotationShape) =>
    Boolean(shape.groupId && (groupSizes.get(shape.groupId) ?? 0) > 1);

  return LAYER_SECTION_ORDER.flatMap((id) => {
    const members = shapes.filter((shape) => getPaintGroup(shape) === id).reverse();
    const rows: LayerRow[] = [];
    const seenGroups = new Set<string>();
    for (const shape of members) {
      if (!isGrouped(shape)) {
        rows.push({ kind: 'shape', shape });
        continue;
      }
      const groupId = shape.groupId!;
      if (seenGroups.has(groupId)) continue;
      seenGroups.add(groupId);
      rows.push({
        kind: 'group',
        groupId,
        members: members.filter((member) => member.groupId === groupId),
      });
    }
    return rows.length ? [{ id, label: LAYER_SECTION_LABELS[id], rows }] : [];
  });
};

/** A group's row label: the name given to the group in the panel, or "Group". */
export const getGroupLabel = (members: readonly AnnotationShape[]): string =>
  members.find((shape) => shape.groupName?.trim())?.groupName?.trim() || 'Group';

export type LayerFlag = 'hidden' | 'locked';

/**
 * Turns a flag on for every given shape, or off when all of them have it already (an eye or
 * lock toggle on a group row). Off removes the field. The same array when nothing changes.
 */
export const toggleLayerFlag = (
  shapes: AnnotationShape[],
  ids: Iterable<string>,
  flag: LayerFlag
): AnnotationShape[] => {
  const wanted = new Set(ids);
  const targets = shapes.filter((shape) => wanted.has(shape.id));
  if (!targets.length) return shapes;
  const turnOn = !targets.every((shape) => shape[flag] === true);
  return shapes.map((shape) => {
    if (!wanted.has(shape.id) || Boolean(shape[flag]) === turnOn) return shape;
    const next = { ...shape };
    if (turnOn) next[flag] = true;
    else delete next[flag];
    return next;
  });
};

/** Gives a shape a name, or clears it when the name is empty. Null when nothing changes. */
export const renameLayer = (
  shapes: AnnotationShape[],
  id: string,
  value: string
): AnnotationShape[] | null => {
  const name = normalizeLayerName(value);
  let changed = false;
  const next = shapes.map((shape) => {
    if (shape.id !== id || shape.name === name) return shape;
    changed = true;
    const renamed = { ...shape };
    if (name) renamed.name = name;
    else delete renamed.name;
    return renamed;
  });
  return changed ? next : null;
};

/** Names a group on every member, or clears the name. Null when nothing changes. */
export const renameGroup = (
  shapes: AnnotationShape[],
  groupId: string,
  value: string
): AnnotationShape[] | null => {
  const name = normalizeLayerName(value);
  let changed = false;
  const next = shapes.map((shape) => {
    if (shape.groupId !== groupId || shape.groupName === name) return shape;
    changed = true;
    const renamed = { ...shape };
    if (name) renamed.groupName = name;
    else delete renamed.groupName;
    return renamed;
  });
  return changed ? next : null;
};
