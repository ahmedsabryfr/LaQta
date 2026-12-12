import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  duplicateShapes,
  expandSelectionByGroup,
  getSelectAllIds,
  getShapesInRect,
  removeShapes,
  toggleSelection,
} from '@/pages/editor/utils/selection';

const rect = (id: string, x = 0, y = 0, extra: Partial<AnnotationShape> = {}): AnnotationShape =>
  ({
    id,
    type: 'rect',
    x,
    y,
    width: 10,
    height: 10,
    stroke: '#f00',
    strokeWidth: 2,
    ...extra,
  }) as AnnotationShape;
const blur = (id: string): AnnotationShape => ({
  id,
  type: 'blur',
  x: 3,
  y: 4,
  width: 10,
  height: 10,
  blurRadius: 24,
});
const ids = (shapes: readonly AnnotationShape[]) => shapes.map((shape) => shape.id);
const counter = () => {
  let n = 0;
  return () => `new${++n}`;
};

describe('group selection', () => {
  it('grows a pick to the rest of its group', () => {
    const shapes = [
      rect('a', 0, 0, { groupId: 'G' }),
      rect('b'),
      rect('c', 0, 0, { groupId: 'G' }),
    ];
    expect(expandSelectionByGroup(shapes, ['c'])).toEqual(['a', 'c']);
    expect(expandSelectionByGroup(shapes, ['b'])).toEqual(['b']);
  });

  it('toggles ids in and out with Shift', () => {
    expect(toggleSelection(['a', 'b'], ['b'])).toEqual(['a']);
    expect(toggleSelection(['a', 'b'], ['c'])).toEqual(['a', 'b', 'c']);
    expect(toggleSelection(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('selects all visible, unlocked shapes', () => {
    const shapes = [
      rect('a'),
      rect('b', 0, 0, { hidden: true }),
      rect('c', 0, 0, { locked: true }),
    ];
    expect(getSelectAllIds(shapes)).toEqual(['a']);
  });
});

describe('getShapesInRect', () => {
  const marquee = { x: 5, y: 5, width: 10, height: 10 };

  it('picks what the marquee touches, never hidden or locked shapes', () => {
    const shapes = [
      rect('r1', 0, 0),
      rect('r2', 50, 50),
      rect('r3', 0, 0, { locked: true }),
      rect('r4', 0, 0, { hidden: true }),
    ];
    expect(getShapesInRect(shapes, marquee)).toEqual(['r1']);
  });

  it('brings in the rest of a touched group, except its locked members', () => {
    const shapes = [
      rect('r1', 0, 0, { groupId: 'G' }),
      rect('r2', 50, 50, { groupId: 'G' }),
      rect('r3', 80, 80, { groupId: 'G', locked: true }),
    ];
    expect(getShapesInRect(shapes, marquee)).toEqual(['r1', 'r2']);
  });
});

describe('removeShapes', () => {
  it('takes step labels with their step and drops groups left with one shape', () => {
    const shapes: AnnotationShape[] = [
      { id: 's', type: 'callout', x: 0, y: 0, number: 1, fill: '#f00', radius: 18 },
      {
        id: 'label',
        type: 'text',
        x: 30,
        y: 0,
        text: 'Click',
        fill: '#f00',
        fontSize: 22,
        fontFamily: 'Poppins',
        stepId: 's',
      },
      rect('a', 0, 0, { groupId: 'G' }),
      rect('b', 0, 0, { groupId: 'G' }),
    ];
    const next = removeShapes(shapes, ['s', 'a']);
    expect(ids(next)).toEqual(['b']);
    expect(next[0]).not.toHaveProperty('groupId');
  });
});

describe('duplicateShapes', () => {
  it('offsets the copies, gives them new ids and a group of their own', () => {
    const shapes = [
      rect('a', 0, 0, { groupId: 'G', groupName: 'Header' }),
      rect('b', 20, 0, { groupId: 'G', groupName: 'Header' }),
      rect('x', 40, 0),
      rect('c', 60, 0),
    ];
    const result = duplicateShapes(shapes, ['a', 'b', 'c'], counter());
    expect(result.ids).toEqual(['new1', 'new3', 'new4']);
    expect(ids(result.shapes)).toEqual(['a', 'b', 'x', 'c', 'new1', 'new3', 'new4']);
    const [copyA, copyB, copyC] = result.shapes.slice(4);
    expect(copyA).toMatchObject({ x: 12, y: 12, groupId: 'new2', groupName: 'Header' });
    expect(copyB).toMatchObject({ x: 32, y: 12, groupId: 'new2' });
    expect(copyC).not.toHaveProperty('groupId');
    // The originals keep their group.
    expect(result.shapes[0]).toBe(shapes[0]);
  });

  it('points a copied step label at the copied step', () => {
    const step: AnnotationShape = {
      id: 's',
      type: 'callout',
      x: 0,
      y: 0,
      number: 1,
      fill: '#f00',
      radius: 18,
    };
    const label: AnnotationShape = {
      id: 't',
      type: 'text',
      x: 30,
      y: 0,
      text: 'Click',
      fill: '#f00',
      fontSize: 22,
      fontFamily: 'Poppins',
      stepId: 's',
    };
    const both = duplicateShapes([step, label], ['s', 't'], counter());
    expect(both.shapes[3]).toMatchObject({ id: 'new2', stepId: 'new1' });
    const labelOnly = duplicateShapes([step, label], ['t'], counter());
    expect(labelOnly.shapes[2]).toMatchObject({ id: 'new1', stepId: 's' });
  });

  it('puts copies above the topmost original of each paint group', () => {
    const result = duplicateShapes([blur('b1'), rect('a1'), rect('x')], ['b1', 'a1'], counter());
    expect(ids(result.shapes)).toEqual(['b1', 'new1', 'a1', 'new2', 'x']);
    // A redaction box stays on whole pixels.
    expect(result.shapes[1]).toMatchObject({ x: 15, y: 16, width: 10, height: 10 });
  });

  it('returns the shapes unchanged when nothing is selected', () => {
    const shapes = [rect('a')];
    expect(duplicateShapes(shapes, [], counter())).toEqual({ shapes, ids: [] });
  });
});
