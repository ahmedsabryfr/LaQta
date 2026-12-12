import { describe, expect, it } from 'vitest';
import type { AnnotationShape, TextShape } from '@/types/annotation';
import {
  boundsIntersect,
  estimateTextBox,
  getShapeBounds,
  unionBounds,
} from '@/pages/editor/utils/shapeBounds';

const box = { x: 10, y: 20, width: 30, height: 40 };

const text = (fields: Partial<TextShape> = {}): TextShape => ({
  id: 't',
  type: 'text',
  x: 100,
  y: 50,
  text: 'abcd',
  fill: '#000000',
  fontSize: 10,
  fontFamily: 'Poppins',
  ...fields,
});

describe('getShapeBounds', () => {
  it.each([
    ['rect', { id: 'r', type: 'rect', ...box, stroke: '#f00', strokeWidth: 4 }],
    ['blur', { id: 'b', type: 'blur', ...box, blurRadius: 24 }],
    ['cover', { id: 'c', type: 'cover', ...box, fill: '#fff' }],
    ['spotlight', { id: 's', type: 'spotlight', ...box }],
    [
      'box highlight',
      { id: 'h', type: 'highlighter', mode: 'line', ...box, color: '#fde047', blend: 'multiply' },
    ],
  ])('uses the stored box of a %s', (_name, shape) => {
    expect(getShapeBounds(shape as AnnotationShape)).toEqual(box);
  });

  it('measures circles and steps from their centre', () => {
    expect(
      getShapeBounds({
        id: 'c',
        type: 'circle',
        x: 50,
        y: 50,
        radius: 10,
        stroke: '#f00',
        strokeWidth: 2,
      })
    ).toEqual({ x: 40, y: 40, width: 20, height: 20 });
    expect(
      getShapeBounds({
        id: 'n',
        type: 'callout',
        x: 100,
        y: 100,
        number: 1,
        fill: '#f00',
        radius: 18,
      })
    ).toEqual({ x: 82, y: 82, width: 36, height: 36 });
  });

  it('includes an arrow control point and room for the head', () => {
    const arrow = {
      id: 'a',
      type: 'arrow' as const,
      points: [0, 0, 100, 0],
      controlPoint: { x: 50, y: 40 },
      stroke: '#f00',
      strokeWidth: 4,
      pointerSize: 18,
    };
    expect(getShapeBounds(arrow)).toEqual({ x: -6, y: -6, width: 112, height: 52 });
    expect(
      getShapeBounds({ ...arrow, points: [10, 10, 20, 30], controlPoint: null, strokeWidth: 2 })
    ).toEqual({
      x: 7,
      y: 7,
      width: 16,
      height: 26,
    });
  });

  it('pads strokes by half their width', () => {
    expect(
      getShapeBounds({
        id: 'p',
        type: 'pen',
        points: [0, 0, 10, 10],
        stroke: '#f00',
        strokeWidth: 4,
      })
    ).toEqual({ x: -2, y: -2, width: 14, height: 14 });
    expect(
      getShapeBounds({
        id: 'h',
        type: 'highlighter',
        mode: 'freehand',
        points: [0, 0, 20, 0],
        strokeWidth: 10,
        color: '#fde047',
        blend: 'multiply',
      })
    ).toEqual({ x: -5, y: -5, width: 30, height: 10 });
  });

  it('uses a text width and height when they are set', () => {
    expect(getShapeBounds(text({ width: 100, height: 30 }))).toEqual({
      x: 100,
      y: 50,
      width: 100,
      height: 30,
    });
  });

  it('estimates an unmeasured text from its font size', () => {
    expect(estimateTextBox(text())).toEqual({ x: 0, y: 0, width: 24, height: 13 });
    const twoLines = getShapeBounds(text({ text: 'ab\nabcd' }));
    expect(twoLines?.width).toBeCloseTo(24);
    expect(twoLines?.height).toBeCloseTo(26);
  });

  it('places a measured text box (with its padding) at the text origin', () => {
    const bounds = getShapeBounds(text(), {
      measureText: () => ({ x: -4, y: -2, width: 50, height: 20 }),
    });
    expect(bounds).toEqual({ x: 96, y: 48, width: 50, height: 20 });
  });

  it('turns the box of a rotated text', () => {
    const bounds = getShapeBounds(text({ x: 0, y: 0, rotation: 90 }), {
      measureText: () => ({ x: 0, y: 0, width: 20, height: 10 }),
    });
    expect(bounds?.x).toBeCloseTo(-10);
    expect(bounds?.y).toBeCloseTo(0);
    expect(bounds?.width).toBeCloseTo(10);
    expect(bounds?.height).toBeCloseTo(20);
  });

  it('falls back to points or a box for a shape type it does not know', () => {
    const line = { id: 'l', type: 'line', points: [0, 0, 10, 0], strokeWidth: 2 };
    expect(getShapeBounds(line as unknown as AnnotationShape)).toEqual({
      x: -1,
      y: -1,
      width: 12,
      height: 2,
    });
    const future = { id: 'f', type: 'future-box', x: 5, y: 5, width: 10, height: 20 };
    expect(getShapeBounds(future as unknown as AnnotationShape)).toEqual({
      x: 5,
      y: 5,
      width: 10,
      height: 20,
    });
  });

  it('spans both the loupe and its source for a magnifier', () => {
    const lens = {
      id: 'm',
      type: 'magnify',
      x: 50,
      y: 50,
      radius: 20,
      sourceX: 10,
      sourceY: 10,
      zoom: 2,
      frame: 'circle',
      stroke: '#000000',
      strokeWidth: 0,
      connector: true,
    };
    expect(getShapeBounds(lens as unknown as AnnotationShape)).toEqual({
      x: 0,
      y: 0,
      width: 70,
      height: 70,
    });
  });
});

describe('unionBounds and boundsIntersect', () => {
  it('joins boxes and skips missing ones', () => {
    expect(
      unionBounds([
        { x: 0, y: 0, width: 10, height: 10 },
        null,
        { x: 20, y: 5, width: 5, height: 10 },
      ])
    ).toEqual({ x: 0, y: 0, width: 25, height: 15 });
    expect(unionBounds([])).toBeNull();
  });

  it('treats touching boxes as intersecting', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(boundsIntersect(a, { x: 10, y: 10, width: 5, height: 5 })).toBe(true);
    expect(boundsIntersect(a, { x: 5, y: 5, width: 1, height: 1 })).toBe(true);
    expect(boundsIntersect(a, { x: 11, y: 0, width: 5, height: 5 })).toBe(false);
  });
});
