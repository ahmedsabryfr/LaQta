import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import { applyStyleToShapes, getSharedStyle } from '@/pages/editor/utils/multiStyle';
import { DEFAULT_TOOL_STYLES, getShapeStyleTool } from '@/pages/editor/utils/toolStyles';

const box = { x: 0, y: 0, width: 10, height: 10 };
const rect = (id: string, stroke: string): AnnotationShape => ({
  id,
  type: 'rect',
  ...box,
  stroke,
  strokeWidth: 4,
  cornerRadius: 20,
});
const text: AnnotationShape = {
  id: 't',
  type: 'text',
  x: 0,
  y: 0,
  text: 'Hi',
  fill: '#ff0000',
  fontSize: 22,
  fontFamily: 'Poppins',
  style: 'plain',
};
const arrow: AnnotationShape = {
  id: 'a',
  type: 'arrow',
  points: [0, 0, 10, 10],
  controlPoint: null,
  stroke: '#ff0000',
  strokeWidth: 4,
  pointerSize: 18,
};
const blur: AnnotationShape = { id: 'b', type: 'blur', ...box, blurRadius: 24 };
const spotlight: AnnotationShape = { id: 's', type: 'spotlight', ...box };

const shared = (shapes: AnnotationShape[]) => getSharedStyle(shapes, DEFAULT_TOOL_STYLES, 1);

describe('getSharedStyle', () => {
  it('maps a shape to the tool that styles it', () => {
    expect(getShapeStyleTool(rect('r', '#000000'))).toBe('rect');
    expect(
      getShapeStyleTool({ ...blur, type: 'nothing' } as unknown as AnnotationShape)
    ).toBeNull();
  });

  it('marks fields whose values differ as mixed', () => {
    const result = shared([rect('r1', '#ff0000'), rect('r2', '#00ff00')]);
    expect(result?.fields).toEqual(['color', 'size', 'shapeFill', 'cornerRadius', 'opacity']);
    expect(result?.mixed).toEqual(['color']);
    expect(result?.style.color).toBe('#ff0000');
  });

  it('keeps size only when every shape measures it the same way', () => {
    expect(shared([rect('r', '#ff0000'), arrow])?.fields).toEqual(['color', 'size', 'opacity']);
    expect(shared([rect('r', '#ff0000'), text])?.fields).toEqual(['color']);
  });

  it('offers nothing when the shapes share no control', () => {
    expect(shared([blur, spotlight])?.fields).toEqual([]);
    expect(shared([])).toBeNull();
  });
});

describe('applyStyleToShapes', () => {
  it('restyles every selected shape the change fits', () => {
    const shapes = [rect('r', '#ff0000'), text, blur];
    const next = applyStyleToShapes(
      shapes,
      ['r', 't', 'b'],
      { color: '#123456' },
      DEFAULT_TOOL_STYLES,
      1
    );
    expect(next[0]).toMatchObject({ stroke: '#123456' });
    expect(next[1]).toMatchObject({ fill: '#123456' });
    expect(next[2]).toBe(blur);
  });

  it('leaves shapes outside the selection alone and returns the same array for no change', () => {
    const shapes = [rect('r1', '#ff0000'), rect('r2', '#ff0000')];
    const next = applyStyleToShapes(shapes, ['r1'], { size: 6 }, DEFAULT_TOOL_STYLES, 1);
    expect(next[0]).toMatchObject({ strokeWidth: 6 });
    expect(next[1]).toBe(shapes[1]);
    expect(
      applyStyleToShapes(shapes, ['r1'], { blurStyle: 'pixelate' }, DEFAULT_TOOL_STYLES, 1)
    ).toBe(shapes);
  });
});
