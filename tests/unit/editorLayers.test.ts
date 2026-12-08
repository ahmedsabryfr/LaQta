import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  getGroupLabel,
  getLayerLabel,
  getLayerSections,
  normalizeLayerName,
  renameGroup,
  renameLayer,
  toggleLayerFlag,
} from '@/pages/editor/utils/layers';

const box = { x: 0, y: 0, width: 10, height: 10 };
const rect = (id: string, extra: Partial<AnnotationShape> = {}): AnnotationShape =>
  ({ id, type: 'rect', ...box, stroke: '#f00', strokeWidth: 2, ...extra }) as AnnotationShape;
const text = (value: string, extra: Partial<AnnotationShape> = {}): AnnotationShape =>
  ({
    id: 't',
    type: 'text',
    x: 0,
    y: 0,
    text: value,
    fill: '#000',
    fontSize: 22,
    fontFamily: 'Poppins',
    ...extra,
  }) as AnnotationShape;

describe('layer labels', () => {
  it('derives a label from the shape', () => {
    expect(getLayerLabel(text('Start here'))).toBe('Text “Start here”');
    expect(getLayerLabel(text('  '))).toBe('Text');
    expect(getLayerLabel(text('abcdefghijklmnopqrstuvwxyz0123'))).toBe(
      'Text “abcdefghijklmnopqrstuvw…”'
    );
    expect(
      getLayerLabel({ id: 'n', type: 'callout', x: 0, y: 0, number: 3, fill: '#f00', radius: 18 })
    ).toBe('Step 3');
    expect(getLayerLabel({ id: 'b', type: 'blur', ...box, blurRadius: 2 })).toBe('Blur');
    expect(getLayerLabel({ id: 'b', type: 'blur', ...box, blurRadius: 2, style: 'pixelate' })).toBe(
      'Pixelate'
    );
    expect(getLayerLabel(rect('r'))).toBe('Rectangle');
    expect(
      getLayerLabel({
        id: 'c',
        type: 'circle',
        x: 0,
        y: 0,
        radius: 4,
        stroke: '#f00',
        strokeWidth: 2,
      })
    ).toBe('Ellipse');
  });

  it('prefers a given name, and an empty name falls back to the derived label', () => {
    expect(getLayerLabel(rect('r', { name: 'Logo' }))).toBe('Logo');
    expect(getLayerLabel(rect('r', { name: '   ' }))).toBe('Rectangle');
    expect(normalizeLayerName('  Logo ')).toBe('Logo');
    expect(normalizeLayerName('   ')).toBeUndefined();
  });

  it('names a group', () => {
    expect(getGroupLabel([rect('a'), rect('b')])).toBe('Group');
    expect(getGroupLabel([rect('a', { groupName: 'Header' })])).toBe('Header');
  });
});

describe('getLayerSections', () => {
  it('lists sections in paint order, frontmost first, without empty ones', () => {
    const shapes: AnnotationShape[] = [
      { id: 'spot', type: 'spotlight', ...box },
      rect('a1'),
      { id: 'b1', type: 'blur', ...box, blurRadius: 24 },
      rect('a2'),
    ];
    const sections = getLayerSections(shapes);
    expect(sections.map((section) => section.label)).toEqual([
      'Annotations',
      'Spotlight',
      'Redactions',
    ]);
    expect(
      sections[0].rows.map((row) => (row.kind === 'shape' ? row.shape.id : row.groupId))
    ).toEqual(['a2', 'a1']);
  });

  it('shows a group as one row at its topmost member', () => {
    const shapes = [rect('a1', { groupId: 'G' }), rect('x'), rect('a2', { groupId: 'G' })];
    const [section] = getLayerSections(shapes);
    expect(section.rows).toHaveLength(2);
    const [groupRow, shapeRow] = section.rows;
    expect(groupRow.kind).toBe('group');
    if (groupRow.kind === 'group') {
      expect(groupRow.members.map((shape) => shape.id)).toEqual(['a2', 'a1']);
    }
    expect(shapeRow).toMatchObject({ kind: 'shape', shape: { id: 'x' } });
  });

  it('gives a group spread over sections a row in each', () => {
    const shapes: AnnotationShape[] = [
      { id: 'b1', type: 'blur', ...box, blurRadius: 24, groupId: 'G' },
      rect('a1', { groupId: 'G' }),
    ];
    const sections = getLayerSections(shapes);
    expect(sections.map((section) => section.rows[0])).toEqual([
      { kind: 'group', groupId: 'G', members: [shapes[1]] },
      { kind: 'group', groupId: 'G', members: [shapes[0]] },
    ]);
  });

  it('shows a lone group member as a plain row', () => {
    const [section] = getLayerSections([rect('a', { groupId: 'G' })]);
    expect(section.rows[0].kind).toBe('shape');
  });
});

describe('layer edits', () => {
  it('hides every given shape, and shows them when all were hidden', () => {
    const shapes = [rect('a'), rect('b', { hidden: true }), rect('c')];
    const hidden = toggleLayerFlag(shapes, ['a', 'b'], 'hidden');
    expect(hidden[0]).toMatchObject({ hidden: true });
    expect(hidden[1]).toBe(shapes[1]);
    expect(hidden[2]).toBe(shapes[2]);
    const shown = toggleLayerFlag(hidden, ['a', 'b'], 'hidden');
    expect(shown[0]).not.toHaveProperty('hidden');
    expect(shown[1]).not.toHaveProperty('hidden');
    expect(toggleLayerFlag(shapes, ['nothing'], 'locked')).toBe(shapes);
  });

  it('renames a shape, and an empty name clears it', () => {
    const shapes = [rect('a', { name: 'Logo' })];
    expect(renameLayer(shapes, 'a', ' Header ')?.[0]).toMatchObject({ name: 'Header' });
    expect(renameLayer(shapes, 'a', '  ')?.[0]).not.toHaveProperty('name');
    expect(renameLayer(shapes, 'a', 'Logo')).toBeNull();
  });

  it('names a group on every member', () => {
    const shapes = [rect('a', { groupId: 'G' }), rect('b', { groupId: 'G' }), rect('c')];
    const named = renameGroup(shapes, 'G', 'Header');
    expect(named?.map((shape) => shape.groupName)).toEqual(['Header', 'Header', undefined]);
    expect(renameGroup(named!, 'G', '')?.[0]).not.toHaveProperty('groupName');
    expect(renameGroup(shapes, 'G', '')).toBeNull();
  });
});
