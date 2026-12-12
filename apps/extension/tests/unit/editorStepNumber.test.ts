import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  areStepsInSequence,
  getFirstStepNumber,
  getNextStepNumber,
  getStepsInOrder,
  renumberSteps,
  getStepConnector,
  getStepLabelIds,
  resolveNextStepNumber,
} from '@/pages/editor/utils/stepNumber';

const step = (id: string, number: number): AnnotationShape => ({
  id,
  type: 'callout',
  x: 0,
  y: 0,
  number,
  fill: '#f00',
  radius: 18,
});
const rect: AnnotationShape = {
  id: 'rect',
  type: 'rect',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  stroke: '#f00',
  strokeWidth: 4,
};

describe('getNextStepNumber', () => {
  it('starts at 1', () => {
    expect(getNextStepNumber([])).toBe(1);
    expect(getNextStepNumber([rect])).toBe(1);
  });

  it('follows the highest step, not the count', () => {
    expect(getNextStepNumber([step('a', 1), step('b', 2)])).toBe(3);
    // Step 2 deleted: the next is still 4, after the highest.
    expect(getNextStepNumber([step('a', 1), step('c', 3)])).toBe(4);
    expect(getNextStepNumber([step('z', 9), rect, step('a', 2)])).toBe(10);
  });

  it('rolls back with the shapes, as undo does', () => {
    const history = [[], [step('a', 1)], [step('a', 1), step('b', 2)]];
    expect(history.map(getNextStepNumber)).toEqual([1, 2, 3]);
  });
});

describe('resolveNextStepNumber', () => {
  const shapes = [step('a', 1), step('b', 2)];

  it('uses a typed number once it is set', () => {
    expect(resolveNextStepNumber(7, shapes)).toBe(7);
  });

  it('derives the number otherwise', () => {
    expect(resolveNextStepNumber(null, shapes)).toBe(3);
    expect(resolveNextStepNumber(0, shapes)).toBe(3);
  });
});

describe('step labels', () => {
  const label = (id: string, stepId?: string) =>
    ({
      id,
      type: 'text',
      x: 0,
      y: 0,
      text: 'Click here',
      fill: '#f00',
      fontSize: 22,
      fontFamily: 'Poppins',
      stepId,
    }) as AnnotationShape;

  it('finds the labels that belong to the given steps only', () => {
    const shapes = [step('a', 1), step('b', 2), label('la', 'a'), label('lb', 'b'), label('free')];
    expect(getStepLabelIds(shapes, new Set(['a']))).toEqual(['la']);
    expect(getStepLabelIds(shapes, new Set(['a', 'b']))).toEqual(['la', 'lb']);
  });

  it('runs the connector from the badge edge to the nearest side of the label', () => {
    const line = getStepConnector({ x: 0, y: 0 }, 10, { x: 50, y: -5, width: 40, height: 10 }, 2);
    expect(line).toEqual([10, 0, 48, 0]);
  });

  it('aims at the nearest corner when the label is off to the side', () => {
    const line = getStepConnector({ x: 0, y: 0 }, 10, { x: 30, y: 40, width: 40, height: 10 });
    expect(line?.[2]).toBe(30);
    expect(line?.[3]).toBe(40);
    expect(line?.[0]).toBeCloseTo(6);
    expect(line?.[1]).toBeCloseTo(8);
  });

  it('draws nothing when the label touches the badge', () => {
    expect(getStepConnector({ x: 0, y: 0 }, 10, { x: 5, y: -5, width: 40, height: 10 })).toBeNull();
  });
});

describe('renumberSteps', () => {
  it('numbers steps back to front from 1, closing gaps and repeats', () => {
    const shapes = [step('a', 4), rect, step('b', 4), step('c', 9)];
    const next = renumberSteps(shapes);
    expect(getStepsInOrder(next).map((shape) => [shape.id, shape.number])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
    // Other shapes are untouched and keep their place.
    expect(next[1]).toBe(rect);
  });

  it('starts from the given number', () => {
    const next = renumberSteps([step('a', 1), step('b', 2)], 5);
    expect(getStepsInOrder(next).map((shape) => shape.number)).toEqual([5, 6]);
  });

  it('follows the stack order, so reordering steps in Layers changes the sequence', () => {
    const next = renumberSteps([step('b', 2), step('a', 1)]);
    expect(next.map((shape) => (shape.type === 'callout' ? shape.number : null))).toEqual([1, 2]);
    expect(next[0].id).toBe('b');
  });

  it('returns the same array when nothing changes, so no undo step is added', () => {
    const shapes = [step('a', 3), rect, step('b', 4)];
    expect(renumberSteps(shapes, 3)).toBe(shapes);
    expect(areStepsInSequence(shapes)).toBe(true);
    expect(areStepsInSequence([step('a', 1), step('b', 3)])).toBe(false);
    expect(renumberSteps([rect])).toEqual([rect]);
  });

  it('clamps the start and keeps numbers in range', () => {
    expect(getStepsInOrder(renumberSteps([step('a', 2)], 0))[0].number).toBe(1);
    expect(getStepsInOrder(renumberSteps([step('a', 2)], Number.NaN))[0].number).toBe(1);
    const late = renumberSteps([step('a', 1), step('b', 1)], 999);
    expect(getStepsInOrder(late).map((shape) => shape.number)).toEqual([999, 999]);
  });

  it('reads the first step number as the default start', () => {
    expect(getFirstStepNumber([])).toBe(1);
    expect(getFirstStepNumber([rect, step('a', 7), step('b', 2)])).toBe(7);
  });
});
