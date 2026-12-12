import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import { getPaintGroup } from '@/pages/editor/stage/stageLayers';
import {
  groupShapes,
  moveLayers,
  pruneSingletonGroups,
  reorderSelection,
  ungroupShapes,
} from '@/pages/editor/utils/layerOrder';

const box = { x: 0, y: 0, width: 10, height: 10 };
const rect = (id: string, extra: Partial<AnnotationShape> = {}): AnnotationShape =>
  ({ id, type: 'rect', ...box, stroke: '#f00', strokeWidth: 2, ...extra }) as AnnotationShape;
const blur = (id: string, extra: Partial<AnnotationShape> = {}): AnnotationShape =>
  ({ id, type: 'blur', ...box, blurRadius: 24, ...extra }) as AnnotationShape;
const cover = (id: string): AnnotationShape => ({ id, type: 'cover', ...box, fill: '#fff' });
const mark = (id: string): AnnotationShape => ({
  id,
  type: 'highlighter',
  mode: 'box',
  ...box,
  color: '#fde047',
  blend: 'multiply',
});

const ids = (shapes: readonly AnnotationShape[]) => shapes.map((shape) => shape.id);
const groupsOf = (shapes: readonly AnnotationShape[]) => shapes.map(getPaintGroup);

// Annotations a1 a2 a3 sit in slots 1, 3 and 5, redactions b1 c1 in slots 2 and 4.
const stack = [mark('h1'), rect('a1'), blur('b1'), rect('a2'), cover('c1'), rect('a3')];

describe('reorderSelection', () => {
  it('steps past the next shape of the same paint group, so every press shows', () => {
    // A plain array swap would have traded places with the blur and changed nothing on screen.
    expect(ids(reorderSelection(stack, ['a1'], 'forward'))).toEqual([
      'h1',
      'a2',
      'b1',
      'a1',
      'c1',
      'a3',
    ]);
    expect(ids(reorderSelection(stack, ['a3'], 'backward'))).toEqual([
      'h1',
      'a1',
      'b1',
      'a3',
      'c1',
      'a2',
    ]);
  });

  it('sends to the front or back of the paint group only', () => {
    expect(ids(reorderSelection(stack, ['a1'], 'front'))).toEqual([
      'h1',
      'a2',
      'b1',
      'a3',
      'c1',
      'a1',
    ]);
    expect(ids(reorderSelection(stack, ['a3'], 'back'))).toEqual([
      'h1',
      'a3',
      'b1',
      'a1',
      'c1',
      'a2',
    ]);
  });

  it('never moves a shape into another paint group', () => {
    for (const mode of ['forward', 'backward', 'front', 'back'] as const) {
      expect(groupsOf(reorderSelection(stack, ['a1', 'b1', 'h1'], mode))).toEqual(groupsOf(stack));
    }
  });

  it('moves a selection across paint groups in each group', () => {
    expect(ids(reorderSelection(stack, ['a1', 'b1'], 'forward'))).toEqual([
      'h1',
      'a2',
      'c1',
      'a1',
      'b1',
      'a3',
    ]);
  });

  it('keeps the selected shapes in their order', () => {
    expect(ids(reorderSelection(stack, ['a1', 'a2'], 'forward'))).toEqual([
      'h1',
      'a3',
      'b1',
      'a1',
      'c1',
      'a2',
    ]);
    expect(ids(reorderSelection(stack, ['a3', 'a1'], 'front'))).toEqual([
      'h1',
      'a2',
      'b1',
      'a1',
      'c1',
      'a3',
    ]);
  });

  it('returns the same array when the shape is already at the edge', () => {
    expect(reorderSelection(stack, ['a3'], 'forward')).toBe(stack);
    expect(reorderSelection(stack, ['a1'], 'back')).toBe(stack);
  });

  it('steps past a whole group at once', () => {
    const grouped = [rect('a1'), rect('g1', { groupId: 'g' }), rect('g2', { groupId: 'g' })];
    expect(ids(reorderSelection(grouped, ['a1'], 'forward'))).toEqual(['g1', 'g2', 'a1']);
    expect(ids(reorderSelection(grouped, ['g1', 'g2'], 'backward'))).toEqual(['g1', 'g2', 'a1']);
  });
});

describe('groupShapes', () => {
  it('makes the members neighbours at the topmost member', () => {
    const shapes = [rect('a1'), rect('x1'), rect('a2'), rect('x2'), rect('a3')];
    const grouped = groupShapes(shapes, ['a1', 'a3'], 'G');
    expect(ids(grouped)).toEqual(['x1', 'a2', 'x2', 'a1', 'a3']);
    expect(grouped.filter((shape) => shape.groupId === 'G').map((shape) => shape.id)).toEqual([
      'a1',
      'a3',
    ]);
  });

  it('keeps every shape in its paint group', () => {
    const shapes = [blur('b1'), cover('c1'), blur('b2'), rect('a1')];
    const grouped = groupShapes(shapes, ['b1', 'b2', 'a1'], 'G');
    expect(ids(grouped)).toEqual(['c1', 'b1', 'b2', 'a1']);
    expect(groupsOf(grouped)).toEqual(groupsOf(shapes));
    expect(grouped.filter((shape) => shape.groupId === 'G')).toHaveLength(3);
  });

  it('replaces an old group and drops a group left with one shape', () => {
    const shapes = [
      rect('p', { groupId: 'old', groupName: 'Old' }),
      rect('q', { groupId: 'old', groupName: 'Old' }),
      rect('r'),
    ];
    const grouped = groupShapes(shapes, ['q', 'r'], 'new');
    expect(grouped.find((shape) => shape.id === 'p')).not.toHaveProperty('groupId');
    expect(grouped.find((shape) => shape.id === 'p')).not.toHaveProperty('groupName');
    expect(grouped.find((shape) => shape.id === 'q')).toMatchObject({ groupId: 'new' });
    expect(grouped.find((shape) => shape.id === 'q')).not.toHaveProperty('groupName');
  });
});

describe('ungroupShapes and pruneSingletonGroups', () => {
  it('dissolves the whole group of any selected member', () => {
    const shapes = [
      rect('a', { groupId: 'G', groupName: 'Header' }),
      rect('b', { groupId: 'G', groupName: 'Header' }),
      rect('c', { groupId: 'H' }),
      rect('d', { groupId: 'H' }),
    ];
    const ungrouped = ungroupShapes(shapes, ['a']);
    expect(ungrouped[0]).not.toHaveProperty('groupId');
    expect(ungrouped[1]).not.toHaveProperty('groupId');
    expect(ungrouped[1]).not.toHaveProperty('groupName');
    expect(ungrouped[2]).toBe(shapes[2]);
    expect(ungroupShapes(shapes, ['nothing'])).toBe(shapes);
  });

  it('removes a group id only one shape carries', () => {
    const shapes = [
      rect('a', { groupId: 'G' }),
      rect('b', { groupId: 'H' }),
      rect('c', { groupId: 'H' }),
    ];
    const pruned = pruneSingletonGroups(shapes);
    expect(pruned[0]).not.toHaveProperty('groupId');
    expect(pruned[1]).toBe(shapes[1]);
    expect(pruneSingletonGroups(pruned)).toBe(pruned);
  });
});

describe('moveLayers', () => {
  it('drops shapes above or below a target in the same section', () => {
    expect(ids(moveLayers(stack, ['a1'], ['a3'], 'above')!)).toEqual([
      'h1',
      'a2',
      'b1',
      'a3',
      'c1',
      'a1',
    ]);
    expect(ids(moveLayers(stack, ['a3'], ['a1'], 'below')!)).toEqual([
      'h1',
      'a3',
      'b1',
      'a1',
      'c1',
      'a2',
    ]);
  });

  it('moves a group block and keeps its order', () => {
    const shapes = [
      rect('g1', { groupId: 'G' }),
      rect('g2', { groupId: 'G' }),
      rect('x'),
      rect('y'),
    ];
    expect(ids(moveLayers(shapes, ['g1', 'g2'], ['y'], 'above')!)).toEqual(['x', 'y', 'g1', 'g2']);
  });

  it('refuses a drop into another section', () => {
    expect(moveLayers(stack, ['a1'], ['b1'], 'above')).toBeNull();
    expect(moveLayers(stack, ['a1', 'b1'], ['a3'], 'above')).toBeNull();
    expect(moveLayers(stack, ['a1'], ['a1'], 'above')).toBeNull();
  });

  it('returns the same array when the drop changes nothing', () => {
    expect(moveLayers(stack, ['a1'], ['a2'], 'below')).toBe(stack);
  });
});
