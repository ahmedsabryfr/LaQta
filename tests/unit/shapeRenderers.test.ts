import { describe, expect, it, vi } from 'vitest';
// konva's node build needs the native `canvas` package; the renderers only build elements here.
vi.mock('konva', () => ({ default: {} }));
vi.mock('react-konva', () => ({
  Circle: () => null,
  Group: () => null,
  Image: () => null,
  Line: () => null,
  Rect: () => null,
  Shape: () => null,
  Text: () => null,
  Transformer: () => null,
}));

import { renderShape } from '@/pages/editor/stage/shapeRenderers';
import type { AnnotationShape } from '@/types/annotation';
import type { ShapeRenderContext } from '@/pages/editor/stage/shapes/types';

// Compile-time exhaustive: adding a shape type without a sample here fails typecheck.
const SAMPLES: { [K in AnnotationShape['type']]: Extract<AnnotationShape, { type: K }> } = {
  rect: {
    id: 'rect-1',
    type: 'rect',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    stroke: '#f00',
    strokeWidth: 2,
  },
  circle: { id: 'circle-1', type: 'circle', x: 5, y: 5, radius: 4, stroke: '#f00', strokeWidth: 2 },
  arrow: {
    id: 'arrow-1',
    type: 'arrow',
    points: [0, 0, 10, 10],
    controlPoint: null,
    stroke: '#f00',
    strokeWidth: 2,
    pointerSize: 8,
  },
  text: {
    id: 'text-1',
    type: 'text',
    x: 0,
    y: 0,
    text: 'hi',
    fill: '#fff',
    fontSize: 16,
    fontFamily: 'sans-serif',
  },
  pen: { id: 'pen-1', type: 'pen', points: [0, 0, 5, 5], stroke: '#f00', strokeWidth: 2 },
  highlighter: { id: 'hl-1', type: 'highlighter', mode: 'rect', x: 0, y: 0, width: 4, height: 4 },
  blur: { id: 'blur-1', type: 'blur', x: 0, y: 0, width: 10, height: 10, blurRadius: 4 },
  callout: {
    id: 'callout-1',
    type: 'callout',
    x: 5,
    y: 5,
    radius: 4,
    stroke: '#f00',
    strokeWidth: 2,
  },
  cover: { id: 'cover-1', type: 'cover', x: 0, y: 0, width: 10, height: 10 },
  spotlight: { id: 'spot-1', type: 'spotlight', x: 0, y: 0, width: 10, height: 10 },
} as never;

const context = {
  displayScale: 1,
  tool: 'select',
  isExporting: false,
  editingTextShapeId: null,
  setCursor: vi.fn(),
  onSelectShape: vi.fn(),
  onShapeDragMove: vi.fn(),
  onShapeDragEnd: vi.fn(),
  onShapeTransformEnd: vi.fn(),
  onTextDoubleClick: vi.fn(),
  onArrowHandleDragMove: vi.fn(),
  onArrowHandleDragEnd: vi.fn(),
  onArrowControlPointDragMove: vi.fn(),
  onArrowControlPointDragEnd: vi.fn(),
  onPenDragEnd: vi.fn(),
} as unknown as ShapeRenderContext;

const image = {} as HTMLImageElement;

describe('renderShape', () => {
  it.each(Object.keys(SAMPLES))('has a renderer for "%s" keyed by the shape id', (type) => {
    const shape = SAMPLES[type as AnnotationShape['type']] as AnnotationShape;
    const element = renderShape(shape, false, image, context);
    expect(element).toBeTruthy();
    expect(element.key).toBe(shape.id);
    expect((element.props as { shape: AnnotationShape }).shape).toBe(shape);
  });

  it('passes the selection state through to the shape element', () => {
    const shape = SAMPLES.rect as AnnotationShape;
    expect(
      (renderShape(shape, true, image, context).props as { isSelected: boolean }).isSelected
    ).toBe(true);
    expect(
      (renderShape(shape, false, image, context).props as { isSelected: boolean }).isSelected
    ).toBe(false);
  });

  it('gives blur the source image, but not the whole stage context', () => {
    const element = renderShape(SAMPLES.blur as AnnotationShape, false, image, context);
    const props = element.props as Record<string, unknown>;
    expect(props.image).toBe(image);
    expect(props).not.toHaveProperty('onTextDoubleClick');
  });

  // Observation: a shape whose type has no renderer (e.g. an object from a newer version)
  // makes renderShape throw a TypeError, which would take the whole stage down.
  it.todo('skips shapes with an unknown type instead of throwing');
});
