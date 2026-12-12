import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import { getPaintGroup, getStagePaintOrder } from '@/pages/editor/stage/stageLayers';

const box = { x: 0, y: 0, width: 10, height: 10 };
const shapes: AnnotationShape[] = [
  { id: 'spot', type: 'spotlight', ...box },
  { id: 'rect', type: 'rect', ...box, stroke: '#f00', strokeWidth: 4 },
  { id: 'blur', type: 'blur', ...box, blurRadius: 24 },
  { id: 'cover', type: 'cover', ...box, fill: '#fff' },
  { id: 'pixel', type: 'blur', ...box, blurRadius: 24, style: 'pixelate' },
  { id: 'callout', type: 'callout', x: 0, y: 0, number: 1, fill: '#f00', radius: 18 },
  { id: 'mark', type: 'highlighter', mode: 'line', ...box, color: '#fde047', blend: 'multiply' },
];

describe('getStagePaintOrder', () => {
  it('paints highlights on their own, under redactions and the dim', () => {
    const order = getStagePaintOrder(shapes);
    expect(order.highlights.map((shape) => shape.id)).toEqual(['mark']);
    expect(order.redactions.map((shape) => shape.id)).not.toContain('mark');
    expect(order.annotations.map((shape) => shape.id)).not.toContain('mark');
  });

  it('paints redactions under the dim, keeping their order', () => {
    const order = getStagePaintOrder(shapes);
    expect(order.redactions.map((shape) => shape.id)).toEqual(['blur', 'cover', 'pixel']);
  });

  it('collects spotlights for the dim and keeps other annotations above it', () => {
    const order = getStagePaintOrder(shapes);
    expect(order.spotlights.map((shape) => shape.id)).toEqual(['spot']);
    expect(order.annotations.map((shape) => shape.id)).toEqual(['spot', 'rect', 'callout']);
  });
});

describe('hidden shapes', () => {
  it('are left out of every paint group', () => {
    const hidden = shapes.map((shape) =>
      ['spot', 'blur', 'mark', 'rect'].includes(shape.id) ? { ...shape, hidden: true } : shape
    );
    const order = getStagePaintOrder(hidden);
    expect(order.highlights).toEqual([]);
    expect(order.spotlights).toEqual([]);
    expect(order.redactions.map((shape) => shape.id)).toEqual(['cover', 'pixel']);
    expect(order.annotations.map((shape) => shape.id)).toEqual(['callout']);
  });

  it('are painted again once shown', () => {
    const shown = shapes.map((shape) => ({ ...shape, hidden: false }));
    expect(getStagePaintOrder(shown).annotations.map((shape) => shape.id)).toEqual([
      'spot',
      'rect',
      'callout',
    ]);
  });
});

describe('getPaintGroup', () => {
  it('puts each shape in the group it paints with', () => {
    expect(Object.fromEntries(shapes.map((shape) => [shape.id, getPaintGroup(shape)]))).toEqual({
      spot: 'spotlight',
      rect: 'annotation',
      blur: 'redaction',
      cover: 'redaction',
      pixel: 'redaction',
      callout: 'annotation',
      mark: 'highlight',
    });
  });
});
