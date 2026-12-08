import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  migrateHistory,
  migrateShape,
  migrateShapes,
  normalizeHighlighterMode,
  normalizeTextStyle,
} from '@/pages/editor/utils/shapeMigration';

const text = (fields: Record<string, unknown>) =>
  ({
    id: 't',
    type: 'text',
    x: 10,
    y: 10,
    text: 'Hello',
    fill: '#ef4444',
    fontSize: 22,
    fontFamily: 'Poppins',
    ...fields,
  }) as unknown as AnnotationShape;

describe('text style migration', () => {
  it.each([
    ['shadow', 'halo'],
    ['outline', 'halo'],
    ['plate', 'label'],
    [undefined, 'halo'],
    ['nonsense', 'halo'],
    ['plain', 'plain'],
    ['note', 'note'],
    ['key', 'key'],
  ])('%s becomes %s', (from, to) => {
    expect(normalizeTextStyle(from)).toBe(to);
  });

  it('drops the old shadow strength and keeps everything else', () => {
    const migrated = migrateShape(text({ style: 'shadow', shadowStrength: 0.8 }));
    expect(migrated).toEqual({ ...text({}), style: 'halo' });
    expect('shadowStrength' in migrated).toBe(false);
  });

  it('returns a current text unchanged (same object)', () => {
    const current = text({ style: 'label' });
    expect(migrateShape(current)).toBe(current);
  });
});

describe('highlighter migration', () => {
  it('turns an old rect wash into an opaque multiply box in the same colour', () => {
    const old = {
      id: 'h',
      type: 'highlighter',
      mode: 'rect',
      x: 5,
      y: 6,
      width: 70,
      height: 20,
      fill: '#facc15',
      opacity: 0.35,
    } as unknown as AnnotationShape;
    expect(migrateShape(old)).toEqual({
      id: 'h',
      type: 'highlighter',
      mode: 'box',
      x: 5,
      y: 6,
      width: 70,
      height: 20,
      color: '#facc15',
      blend: 'multiply',
    });
  });

  it('turns a chisel stroke into a freehand marker as wide as its chisel', () => {
    const old = {
      id: 'h',
      type: 'highlighter',
      mode: 'chisel',
      points: [0, 0, 40, 2],
      stroke: '#4ade80',
      strokeWidth: 10,
      chiselHeight: 24,
      opacity: 0.35,
      lineCap: 'square',
      lineJoin: 'bevel',
    } as unknown as AnnotationShape;
    expect(migrateShape(old)).toEqual({
      id: 'h',
      type: 'highlighter',
      mode: 'freehand',
      points: [0, 0, 40, 2],
      strokeWidth: 24,
      color: '#4ade80',
      blend: 'multiply',
    });
  });

  it('tells a mode-less shape apart by its points', () => {
    expect(normalizeHighlighterMode(undefined, { points: [1, 2] })).toBe('freehand');
    expect(normalizeHighlighterMode(undefined, {})).toBe('box');
    expect(normalizeHighlighterMode('underline')).toBe('underline');
  });

  it('leaves a current highlight alone', () => {
    const current = {
      id: 'h',
      type: 'highlighter',
      mode: 'line',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      color: '#fde047',
      blend: 'lighten',
    } as AnnotationShape;
    expect(migrateShape(current)).toBe(current);
  });
});

describe('restored sessions', () => {
  it('migrates every history entry and keeps untouched entries as they were', () => {
    const rect = { id: 'r', type: 'rect', x: 0, y: 0, width: 5, height: 5 } as AnnotationShape;
    const clean = [rect];
    const history = [clean, [rect, text({ style: 'outline' })]];
    const migrated = migrateHistory(history);
    expect(migrated[0]).toBe(clean);
    expect((migrated[1][1] as { style: string }).style).toBe('halo');
    expect(migrateShapes(clean)).toBe(clean);
  });

  it('survives a malformed entry', () => {
    expect(migrateHistory([null as unknown as AnnotationShape[]])).toEqual([[]]);
  });
});

describe('layer fields', () => {
  const rect = (fields: Record<string, unknown> = {}) =>
    ({
      id: 'r',
      type: 'rect',
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      stroke: '#f00',
      strokeWidth: 2,
      ...fields,
    }) as unknown as AnnotationShape;

  it('leaves a shape without layer fields as it was (same object)', () => {
    const old = rect();
    expect(migrateShape(old)).toBe(old);
    const list = [old];
    expect(migrateShapes(list)).toBe(list);
  });

  it('keeps valid layer fields (same object)', () => {
    const named = rect({
      name: 'Logo',
      hidden: true,
      locked: false,
      groupId: 'g1',
      groupName: 'Header',
    });
    expect(migrateShape(named)).toBe(named);
  });

  it('drops layer fields of the wrong type and keeps the rest', () => {
    const junk = rect({ name: '  ', hidden: 'yes', locked: 1, groupId: 5, groupName: 'Header' });
    expect(migrateShape(junk)).toEqual(rect());
  });

  it('drops a group name without a group', () => {
    expect(migrateShape(rect({ groupName: 'Header' }))).toEqual(rect());
    expect(migrateShape(rect({ groupId: 'g', groupName: '' }))).toEqual(rect({ groupId: 'g' }));
  });

  it('cleans the layer fields of a migrated text too', () => {
    const migrated = migrateShape(text({ style: 'shadow', hidden: 'no', name: 'Title' }));
    expect(migrated).toEqual({ ...text({}), style: 'halo', name: 'Title' });
  });
});
