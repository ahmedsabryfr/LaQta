// The Phase 4 shape model: ellipses, fills, lines and magnifiers, and converting a selected shape
// between the variants of its rail entry.
import { describe, expect, it } from 'vitest';
import type {
  AnnotationShape,
  BlurShape,
  CircleShape,
  CoverShape,
  LineShape,
  MagnifyShape,
  RectShape,
} from '@/types/annotation';
import { ellipseFromDrag, isTooSmallToKeep } from '@/pages/editor/utils/drawGeometry';
import { getShapeBounds } from '@/pages/editor/utils/shapeBounds';
import { cropAndRebaseShapes } from '@/pages/editor/utils/cropUtils';
import { moveShape } from '@/pages/editor/utils/editorMath';
import { migrateHistory, migrateShape } from '@/pages/editor/utils/shapeMigration';
import { getLayerLabel } from '@/pages/editor/utils/layers';
import { getPaintGroup } from '@/pages/editor/stage/stageLayers';
import { duplicateShapes } from '@/pages/editor/utils/selection';
import {
  MAGNIFY_ZOOM_MAX,
  MAGNIFY_ZOOM_MIN,
  MIN_MAGNIFY_RADIUS,
  getMagnifySourceRadius,
  layoutMagnifier,
} from '@/pages/editor/utils/magnifyGeometry';
import {
  convertBoxShape,
  convertRedaction,
  getRedactionVariant,
  getShapeFillColor,
} from '@/pages/editor/utils/shapeVariants';

const circle = (fields: Partial<CircleShape> = {}): CircleShape => ({
  id: 'c',
  type: 'circle',
  x: 50,
  y: 40,
  radius: 20,
  stroke: '#ef4444',
  strokeWidth: 4,
  ...fields,
});

const rect = (fields: Partial<RectShape> = {}): RectShape => ({
  id: 'r',
  type: 'rect',
  x: 10,
  y: 20,
  width: 60,
  height: 30,
  stroke: '#ef4444',
  strokeWidth: 4,
  cornerRadius: 20,
  ...fields,
});

const line = (fields: Partial<LineShape> = {}): LineShape => ({
  id: 'l',
  type: 'line',
  points: [10, 10, 110, 60],
  stroke: '#ef4444',
  strokeWidth: 4,
  ...fields,
});

const magnify = (fields: Partial<MagnifyShape> = {}): MagnifyShape => ({
  id: 'm',
  type: 'magnify',
  x: 200,
  y: 100,
  radius: 40,
  sourceX: 60,
  sourceY: 150,
  zoom: 2,
  frame: 'circle',
  stroke: '#ef4444',
  strokeWidth: 4,
  connector: true,
  ...fields,
});

const blur = (fields: Partial<BlurShape> = {}): BlurShape => ({
  id: 'b',
  type: 'blur',
  x: 10,
  y: 10,
  width: 40,
  height: 20,
  blurRadius: 24,
  style: 'pixelate',
  opacity: 1,
  ...fields,
});

const cover = (fields: Partial<CoverShape> = {}): CoverShape => ({
  id: 'v',
  type: 'cover',
  x: 10.4,
  y: 10.6,
  width: 40,
  height: 20,
  fill: '#123456',
  cornerRadius: 10,
  opacity: 1,
  ...fields,
});

describe('ellipse', () => {
  it('draws by its bounding box, and Shift makes a circle on the longer side', () => {
    expect(ellipseFromDrag({ x: 10, y: 10 }, { x: 70, y: 30 }, false)).toEqual({
      x: 40,
      y: 20,
      radius: 30,
      radiusY: 10,
    });
    // Dragging up and left gives the same box.
    expect(ellipseFromDrag({ x: 70, y: 30 }, { x: 10, y: 10 }, false)).toEqual({
      x: 40,
      y: 20,
      radius: 30,
      radiusY: 10,
    });
    expect(ellipseFromDrag({ x: 10, y: 10 }, { x: 70, y: 30 }, true)).toEqual({
      x: 40,
      y: 40,
      radius: 30,
    });
  });

  it('bounds an ellipse by both radii and a circle by one', () => {
    expect(getShapeBounds(circle({ radiusY: 5 }))).toEqual({ x: 30, y: 35, width: 40, height: 10 });
    expect(getShapeBounds(circle())).toEqual({ x: 30, y: 20, width: 40, height: 40 });
  });

  it('is too small when either radius is under the minimum', () => {
    expect(isTooSmallToKeep(circle({ radius: 20, radiusY: 1 }), 1)).toBe(true);
    expect(isTooSmallToKeep(circle({ radius: 1, radiusY: 20 }), 1)).toBe(true);
    expect(isTooSmallToKeep(circle({ radius: 20, radiusY: 20 }), 1)).toBe(false);
    expect(isTooSmallToKeep(circle({ radius: 3 }), 1)).toBe(false);
    expect(isTooSmallToKeep(circle({ radius: 1 }), 1)).toBe(true);
  });

  it('keeps its vertical radius through a crop', () => {
    const [cropped] = cropAndRebaseShapes([circle({ radiusY: 5 })], {
      x: 20,
      y: 20,
      width: 100,
      height: 100,
    });
    expect(cropped).toMatchObject({ x: 30, y: 20, radius: 20, radiusY: 5 });
  });
});

describe('line', () => {
  it('bounds its points with half the stroke around them', () => {
    expect(getShapeBounds(line())).toEqual({ x: 8, y: 8, width: 104, height: 54 });
  });

  it('is too small under the minimum length', () => {
    expect(isTooSmallToKeep(line({ points: [0, 0, 2, 2] }), 1)).toBe(true);
    expect(isTooSmallToKeep(line({ points: [0, 0, 2, 2] }), 4)).toBe(false);
  });

  it('moves, crops and paints like other annotations', () => {
    expect(moveShape(line(), 5, -5).points).toEqual([15, 5, 115, 55]);
    const [cropped] = cropAndRebaseShapes([line()], { x: 10, y: 10, width: 200, height: 200 });
    expect((cropped as LineShape).points).toEqual([0, 0, 100, 50]);
    expect(getPaintGroup(line())).toBe('annotation');
    expect(getLayerLabel(line())).toBe('Line');
  });
});

describe('shape fill and old sessions', () => {
  it('opens shapes saved before ellipses and fills unchanged (same objects)', () => {
    const shapes: AnnotationShape[] = [circle(), rect(), line()];
    const [migrated] = migrateHistory([shapes]);
    expect(migrated).toBe(shapes);
  });

  it('keeps a valid fill and ellipse radius', () => {
    const shape = circle({ radiusY: 8, fill: 'tint' });
    expect(migrateShape(shape)).toBe(shape);
    const solid = rect({ fill: 'solid' });
    expect(migrateShape(solid)).toBe(solid);
  });

  it('drops a damaged fill or ellipse radius', () => {
    const damaged = circle({ radiusY: -3, fill: 'gradient' as never });
    const migrated = migrateShape(damaged) as CircleShape;
    expect(migrated).not.toHaveProperty('fill');
    expect(migrated).not.toHaveProperty('radiusY');
    expect(migrated.radius).toBe(20);
    expect(migrateShape(rect({ fill: 3 as never }))).not.toHaveProperty('fill');
  });
});

describe('magnify', () => {
  it('bounds the loupe and its source together', () => {
    // Loupe 160..240 x 60..140; source (half 20) 40..80 x 130..170; plus half the border.
    expect(getShapeBounds(magnify())).toEqual({ x: 38, y: 58, width: 204, height: 114 });
  });

  it('is too small when its source is under the minimum', () => {
    expect(isTooSmallToKeep(magnify({ radius: 3, zoom: 2 }), 1)).toBe(true);
    expect(isTooSmallToKeep(magnify(), 1)).toBe(false);
  });

  it('moves and duplicates with its source', () => {
    const moved = moveShape(magnify(), 10, 20);
    expect(moved).toMatchObject({ x: 210, y: 120, sourceX: 70, sourceY: 170 });
    const { shapes, ids } = duplicateShapes([magnify()], ['m'], () => 'copy');
    expect(ids).toEqual(['copy']);
    expect(shapes[1]).toMatchObject({ x: 212, y: 112, sourceX: 72, sourceY: 162 });
  });

  it('shifts loupe and source together on crop, and goes when either is cropped away', () => {
    const [cropped] = cropAndRebaseShapes([magnify()], { x: 30, y: 50, width: 300, height: 200 });
    expect(cropped).toMatchObject({ x: 170, y: 50, sourceX: 30, sourceY: 100, radius: 40 });
    expect(
      cropAndRebaseShapes([magnify()], { x: 150, y: 0, width: 200, height: 120 })
    ).toHaveLength(0);
  });

  it('clamps a stored zoom and fills in a missing frame and connector', () => {
    const migrated = migrateShape(
      magnify({ zoom: 40, frame: 'hexagon' as never, connector: undefined as never })
    ) as MagnifyShape;
    expect(migrated.zoom).toBe(MAGNIFY_ZOOM_MAX);
    expect(migrated.frame).toBe('circle');
    expect(migrated.connector).toBe(true);
    expect((migrateShape(magnify({ zoom: 1 })) as MagnifyShape).zoom).toBe(MAGNIFY_ZOOM_MIN);
    expect((migrateShape(magnify({ radius: 0 })) as MagnifyShape).radius).toBe(MIN_MAGNIFY_RADIUS);
  });

  it('leaves a valid magnifier as it is', () => {
    const shape = magnify({ frame: 'rounded', connector: false, zoom: 3 });
    expect(migrateShape(shape)).toBe(shape);
  });

  it('is an annotation named Magnifier in the Layers panel', () => {
    expect(getPaintGroup(magnify())).toBe('annotation');
    expect(getLayerLabel(magnify())).toBe('Magnifier');
  });
});

describe('redaction variants', () => {
  const defaults = { coverColor: '#ffffff', coverCornerRadius: 0, blurRadius: 30 };

  it('names the variant of a redaction', () => {
    expect(getRedactionVariant(blur())).toBe('pixelate');
    expect(getRedactionVariant(blur({ style: undefined }))).toBe('gaussian');
    expect(getRedactionVariant(cover())).toBe('solid');
  });

  it('does nothing when the redaction already is that variant', () => {
    expect(convertRedaction(blur(), 'pixelate', defaults)).toBeNull();
    expect(convertRedaction(cover(), 'solid', defaults)).toBeNull();
  });

  it('switches pixelate and blur by style alone', () => {
    expect(convertRedaction(blur(), 'gaussian', defaults)).toEqual(blur({ style: 'gaussian' }));
  });

  it('turns a blur box into a cover in the Solid colour, keeping the box and layer fields', () => {
    const converted = convertRedaction(
      blur({ name: 'Password', locked: true, groupId: 'g', groupName: 'Form' }),
      'solid',
      defaults
    );
    expect(converted).toEqual({
      id: 'b',
      type: 'cover',
      x: 10,
      y: 10,
      width: 40,
      height: 20,
      fill: '#ffffff',
      cornerRadius: 0,
      opacity: 1,
      name: 'Password',
      locked: true,
      groupId: 'g',
      groupName: 'Form',
    });
  });

  it('turns a cover into a blur box on whole pixels', () => {
    const converted = convertRedaction(cover({ hidden: true }), 'pixelate', defaults);
    expect(converted).toMatchObject({
      id: 'v',
      type: 'blur',
      style: 'pixelate',
      blurRadius: 30,
      opacity: 1,
      hidden: true,
    });
    const box = converted as BlurShape;
    for (const value of [box.x, box.y, box.width, box.height]) {
      expect(Number.isInteger(value)).toBe(true);
    }
    // Grown outward, so the blur still covers everything the cover did.
    expect(box.x).toBeLessThanOrEqual(10.4);
    expect(box.x + box.width).toBeGreaterThanOrEqual(50.4);
    expect(converted).not.toHaveProperty('fill');
    expect(converted).not.toHaveProperty('cornerRadius');
  });
});

describe('shape variants', () => {
  it('turns a rectangle into the ellipse inside its box and back', () => {
    const ellipse = convertBoxShape(rect({ fill: 'tint', opacity: 0.5 }), 'circle', 20);
    expect(ellipse).toEqual({
      id: 'r',
      type: 'circle',
      x: 40,
      y: 35,
      radius: 30,
      radiusY: 15,
      stroke: '#ef4444',
      strokeWidth: 4,
      fill: 'tint',
      opacity: 0.5,
    });
    const back = convertBoxShape(ellipse as CircleShape, 'rect', 20);
    expect(back).toMatchObject({ type: 'rect', x: 10, y: 20, width: 60, height: 30, fill: 'tint' });
  });

  it('makes a square into a circle without a vertical radius', () => {
    const converted = convertBoxShape(rect({ width: 40, height: 40 }), 'circle', 20);
    expect(converted).not.toHaveProperty('radiusY');
    expect(convertBoxShape(circle(), 'circle', 20)).toBeNull();
  });
});

describe('shape fill colour', () => {
  it('is transparent without a fill, the stroke when solid and a light stroke when tinted', () => {
    expect(getShapeFillColor('#ff8000', undefined)).toBe('transparent');
    expect(getShapeFillColor('#ff8000', 'solid')).toBe('#ff8000');
    expect(getShapeFillColor('#ff8000', 'tint')).toBe('rgba(255, 128, 0, 0.2)');
  });
});

describe('placing a new magnifier', () => {
  const image = { width: 1000, height: 600 };

  it('sizes the loupe from the source and zoom and keeps the source where it was dragged', () => {
    const loupe = layoutMagnifier({ x: 200, y: 300, half: 40 }, 2, image, 1);
    expect(loupe.radius).toBe(80);
    expect(loupe).toMatchObject({ sourceX: 200, sourceY: 300, zoom: 2 });
    expect(getMagnifySourceRadius(loupe)).toBe(40);
    // Diagonally up and to the right, a 16 px gap (at 1x) beyond the source and loupe.
    const offset = (40 + 80 + 16) / Math.SQRT2;
    expect(loupe.x).toBeCloseTo(200 + offset);
    expect(loupe.y).toBeCloseTo(300 - offset);
  });

  it('never makes a loupe smaller than the minimum or wider than half the image', () => {
    expect(layoutMagnifier({ x: 500, y: 300, half: 0 }, 2, image, 1).radius).toBe(
      MIN_MAGNIFY_RADIUS
    );
    expect(layoutMagnifier({ x: 500, y: 300, half: 400 }, 4, image, 1).radius).toBe(150);
  });

  it('keeps the whole loupe inside the image', () => {
    const loupe = layoutMagnifier({ x: 980, y: 20, half: 30 }, 3, image, 1);
    expect(loupe.x - loupe.radius).toBeGreaterThanOrEqual(0);
    expect(loupe.x + loupe.radius).toBeLessThanOrEqual(image.width);
    expect(loupe.y - loupe.radius).toBeGreaterThanOrEqual(0);
    expect(loupe.y + loupe.radius).toBeLessThanOrEqual(image.height);
  });

  it('clamps an out-of-range zoom', () => {
    expect(layoutMagnifier({ x: 500, y: 300, half: 20 }, 50, image, 1).zoom).toBe(MAGNIFY_ZOOM_MAX);
  });
});
