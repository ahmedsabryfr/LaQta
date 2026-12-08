import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  applyShapeOffsets,
  computeAlignOffsets,
  computeDistributeOffsets,
  getAlignUnits,
} from '@/pages/editor/utils/alignment';

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<AnnotationShape> = {}
): AnnotationShape =>
  ({
    id,
    type: 'rect',
    x,
    y,
    width,
    height,
    stroke: '#f00',
    strokeWidth: 2,
    ...extra,
  }) as AnnotationShape;

const shapes = [rect('r1', 0, 0, 10, 10), rect('r2', 20, 30, 10, 20), rect('r3', 50, 10, 20, 10)];
const all = ['r1', 'r2', 'r3'];

const offsetsOf = (map: Map<string, { dx: number; dy: number }>) => Object.fromEntries(map);

describe('align', () => {
  it.each([
    ['left', { r2: { dx: -20, dy: 0 }, r3: { dx: -50, dy: 0 } }],
    ['right', { r1: { dx: 60, dy: 0 }, r2: { dx: 40, dy: 0 } }],
    ['hcenter', { r1: { dx: 30, dy: 0 }, r2: { dx: 10, dy: 0 }, r3: { dx: -25, dy: 0 } }],
    ['top', { r2: { dx: 0, dy: -30 }, r3: { dx: 0, dy: -10 } }],
    ['bottom', { r1: { dx: 0, dy: 40 }, r3: { dx: 0, dy: 30 } }],
    ['vmiddle', { r1: { dx: 0, dy: 20 }, r2: { dx: 0, dy: -15 }, r3: { dx: 0, dy: 10 } }],
  ] as const)('%s lines the shapes up on the selection box', (mode, expected) => {
    expect(offsetsOf(computeAlignOffsets(getAlignUnits(shapes, all), mode))).toEqual(expected);
  });

  it('moves a group as one block', () => {
    const grouped = [
      rect('r1', 0, 0, 10, 10, { groupId: 'g' }),
      rect('r2', 20, 30, 10, 20, { groupId: 'g' }),
      rect('r3', 50, 10, 20, 10),
    ];
    const units = getAlignUnits(grouped, all);
    expect(units.map((unit) => unit.ids)).toEqual([['r1', 'r2'], ['r3']]);
    expect(units[0].bounds).toEqual({ x: 0, y: 0, width: 30, height: 50 });
    expect(offsetsOf(computeAlignOffsets(units, 'right'))).toEqual({
      r1: { dx: 40, dy: 0 },
      r2: { dx: 40, dy: 0 },
    });
  });

  it('leaves locked shapes where they are', () => {
    const withLocked = [shapes[0], shapes[1], rect('r3', 50, 10, 20, 10, { locked: true })];
    const offsets = computeAlignOffsets(getAlignUnits(withLocked, all), 'left');
    expect(offsetsOf(offsets)).toEqual({ r2: { dx: -20, dy: 0 } });
    // Even an offset handed in for a locked shape does not move it.
    const moved = applyShapeOffsets(withLocked, new Map([['r3', { dx: 5, dy: 5 }]]));
    expect(moved).toBe(withLocked);
  });

  it('needs two units', () => {
    expect(computeAlignOffsets(getAlignUnits(shapes, ['r1']), 'left').size).toBe(0);
    const grouped = [
      rect('a', 0, 0, 5, 5, { groupId: 'g' }),
      rect('b', 10, 0, 5, 5, { groupId: 'g' }),
    ];
    expect(computeAlignOffsets(getAlignUnits(grouped, ['a', 'b']), 'left').size).toBe(0);
  });

  it('keeps a blur box on whole pixels', () => {
    const mixed: AnnotationShape[] = [
      rect('r', 0, 0, 21, 10),
      { id: 'b', type: 'blur', x: 10, y: 0, width: 4, height: 4, blurRadius: 24 },
    ];
    const offsets = computeAlignOffsets(getAlignUnits(mixed, ['r', 'b']), 'hcenter');
    expect(offsets.get('b')).toEqual({ dx: -1.5, dy: 0 });
    const blur = applyShapeOffsets(mixed, offsets).find((shape) => shape.id === 'b');
    expect(blur).toMatchObject({ x: 9, y: 0, width: 4, height: 4 });
  });
});

describe('distribute', () => {
  it('spaces three shapes with equal gaps, keeping the outer ones', () => {
    const row = [rect('a', 0, 0, 10, 10), rect('b', 15, 0, 10, 10), rect('c', 60, 0, 20, 10)];
    expect(
      offsetsOf(computeDistributeOffsets(getAlignUnits(row, ['a', 'b', 'c']), 'horizontal'))
    ).toEqual({ b: { dx: 15, dy: 0 } });
  });

  it('works vertically', () => {
    const column = [rect('a', 0, 0, 10, 10), rect('b', 0, 12, 10, 10), rect('c', 0, 50, 10, 10)];
    expect(
      offsetsOf(computeDistributeOffsets(getAlignUnits(column, ['a', 'b', 'c']), 'vertical'))
    ).toEqual({ b: { dx: 0, dy: 13 } });
  });

  it('counts a group as one unit', () => {
    const row = [
      rect('a', 0, 0, 10, 10, { groupId: 'g' }),
      rect('b', 5, 0, 10, 10, { groupId: 'g' }),
      rect('c', 40, 0, 10, 10),
      rect('d', 100, 0, 20, 10),
    ];
    const units = getAlignUnits(row, ['a', 'b', 'c', 'd']);
    expect(units).toHaveLength(3);
    expect(offsetsOf(computeDistributeOffsets(units, 'horizontal'))).toEqual({
      c: { dx: 12.5, dy: 0 },
    });
  });

  it('needs three units', () => {
    const pair = [rect('a', 0, 0, 10, 10), rect('b', 40, 0, 10, 10)];
    expect(computeDistributeOffsets(getAlignUnits(pair, ['a', 'b']), 'horizontal').size).toBe(0);
  });
});

describe('applyShapeOffsets', () => {
  it('returns the same array when nothing moves', () => {
    expect(applyShapeOffsets(shapes, new Map())).toBe(shapes);
    expect(applyShapeOffsets(shapes, new Map([['r1', { dx: 0, dy: 0 }]]))).toBe(shapes);
  });

  it('moves point shapes by their points', () => {
    const pen: AnnotationShape = {
      id: 'p',
      type: 'pen',
      points: [0, 0, 10, 10],
      stroke: '#f00',
      strokeWidth: 2,
    };
    const [moved] = applyShapeOffsets([pen], new Map([['p', { dx: 3, dy: -2 }]]));
    expect(moved).toMatchObject({ points: [3, -2, 13, 8] });
  });
});
