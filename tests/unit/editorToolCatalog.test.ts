import { describe, expect, it } from 'vitest';
import type { AnnotationTool } from '@/types/annotation';
import {
  RAIL_ENTRIES,
  TOOL_ENTRIES,
  TOOL_GROUPS,
  getActiveVariant,
  getRailEntry,
  getRailLabel,
  getRailShortcuts,
  getToolForKey,
  getToolLabel,
  getToolShortcut,
} from '@/pages/editor/utils/toolCatalog';
import { SHORTCUT_SECTIONS } from '@/pages/editor/utils/shortcutList';

const ALL_TOOLS: AnnotationTool[] = [
  'select',
  'crop',
  'rect',
  'circle',
  'arrow',
  'text',
  'pen',
  'highlighter',
  'blur',
  'callout',
  'cover',
  'spotlight',
  'line',
  'magnify',
];

describe('tool catalog', () => {
  it('lists every tool exactly once', () => {
    const ids = TOOL_ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...ALL_TOOLS].sort());
  });

  it('gives every tool a unique single letter, aliases included', () => {
    const keys = TOOL_ENTRIES.flatMap((entry) => [entry.shortcut, ...(entry.aliases ?? [])]);
    for (const key of keys) expect(key).toMatch(/^[A-Z]$/);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps the agreed letters', () => {
    const map = Object.fromEntries(TOOL_ENTRIES.map((entry) => [entry.id, entry.shortcut]));
    expect(map).toEqual({
      select: 'V',
      arrow: 'A',
      rect: 'R',
      circle: 'O',
      line: 'L',
      text: 'T',
      pen: 'P',
      highlighter: 'H',
      callout: 'N',
      spotlight: 'S',
      magnify: 'Z',
      blur: 'B',
      cover: 'M',
      crop: 'C',
    });
  });

  it('groups tools as select, draw, emphasize, redact and crop', () => {
    expect(TOOL_GROUPS.map((group) => group.id)).toEqual(['select', 'draw', 'emphasize', 'redact']);
  });

  it('names tools for the rail and the context bar', () => {
    expect(getToolLabel('circle')).toBe('Ellipse');
    expect(getToolLabel('callout')).toBe('Step number');
    expect(getToolShortcut('crop')).toBe('C');
    expect(getRailLabel('circle')).toBe('Shape');
    expect(getRailLabel('cover')).toBe('Redact');
    expect(getRailLabel('magnify')).toBe('Magnify');
  });
});

describe('rail entries', () => {
  it('shows one Shape and one Redact button for their tools', () => {
    expect(RAIL_ENTRIES.map((entry) => entry.id)).toEqual([
      'select',
      'arrow',
      'shape',
      'text',
      'pen',
      'highlighter',
      'callout',
      'spotlight',
      'magnify',
      'redact',
      'crop',
    ]);
    expect(getRailEntry('rect')?.id).toBe('shape');
    expect(getRailEntry('circle')?.id).toBe('shape');
    expect(getRailEntry('line')?.id).toBe('shape');
    expect(getRailEntry('blur')?.id).toBe('redact');
    expect(getRailEntry('cover')?.id).toBe('redact');
  });

  it('lists every letter of an entry in its tooltip', () => {
    expect(getRailShortcuts(getRailEntry('rect')!)).toBe('R O L');
    expect(getRailShortcuts(getRailEntry('cover')!)).toBe('B M');
    expect(getRailShortcuts(getRailEntry('magnify')!)).toBe('Z');
  });

  it('offers Rectangle, Ellipse and Line, and Pixelate, Blur and Solid', () => {
    expect(getRailEntry('rect')?.variants?.map((variant) => variant.label)).toEqual([
      'Rectangle',
      'Ellipse',
      'Line',
    ]);
    expect(getRailEntry('blur')?.variants?.map((variant) => variant.label)).toEqual([
      'Pixelate',
      'Blur',
      'Solid',
    ]);
  });

  it('finds the active variant from the tool and the blur style', () => {
    const redact = getRailEntry('blur')!;
    expect(getActiveVariant(redact, 'blur', 'pixelate')?.id).toBe('pixelate');
    expect(getActiveVariant(redact, 'blur', 'gaussian')?.id).toBe('gaussian');
    expect(getActiveVariant(redact, 'cover', 'pixelate')?.id).toBe('solid');
    expect(getActiveVariant(getRailEntry('line')!, 'line')?.id).toBe('line');
    expect(getActiveVariant(getRailEntry('arrow')!, 'arrow')).toBeUndefined();
  });

  it('every variant is one of its entry tools', () => {
    for (const entry of RAIL_ENTRIES) {
      const tools = entry.tools.map((tool) => tool.id);
      for (const variant of entry.variants ?? []) expect(tools).toContain(variant.tool);
    }
  });
});

describe('getToolForKey', () => {
  it('maps a bare letter in either case', () => {
    expect(getToolForKey('v')).toBe('select');
    expect(getToolForKey('A')).toBe('arrow');
    expect(getToolForKey('o')).toBe('circle');
    expect(getToolForKey('n')).toBe('callout');
  });

  it('picks the Shape variants, the Redact tools and Magnify by letter', () => {
    expect(getToolForKey('r')).toBe('rect');
    expect(getToolForKey('o')).toBe('circle');
    expect(getToolForKey('l')).toBe('line');
    expect(getToolForKey('b')).toBe('blur');
    expect(getToolForKey('m')).toBe('cover');
    expect(getToolForKey('z')).toBe('magnify');
    expect(getToolForKey('c')).toBe('crop');
  });

  it('keeps X as an unadvertised alias for Cover', () => {
    expect(getToolForKey('x')).toBe('cover');
    expect(getToolForKey('m')).toBe('cover');
  });

  it('ignores keys held with Ctrl, Cmd or Alt', () => {
    expect(getToolForKey('c', { ctrlKey: true })).toBeNull();
    expect(getToolForKey('c', { metaKey: true })).toBeNull();
    expect(getToolForKey('a', { altKey: true })).toBeNull();
  });

  it('ignores digits, named keys and unused letters', () => {
    expect(getToolForKey('1')).toBeNull();
    expect(getToolForKey('0')).toBeNull();
    expect(getToolForKey('Enter')).toBeNull();
    expect(getToolForKey('q')).toBeNull();
    expect(getToolForKey('?')).toBeNull();
  });
});

describe('shortcut list', () => {
  it('shows every tool shortcut in the dialog', () => {
    const tools = SHORTCUT_SECTIONS.find((section) => section.title === 'Tools');
    expect(tools?.rows.map((row) => row.keys)).toEqual(TOOL_ENTRIES.map((e) => e.shortcut));
  });

  it('names a tool that shares a rail entry with its entry', () => {
    const tools = SHORTCUT_SECTIONS.find((section) => section.title === 'Tools');
    const rows = Object.fromEntries(tools?.rows.map((row) => [row.keys, row.label]) ?? []);
    expect(rows).toMatchObject({
      R: 'Shape: Rectangle',
      O: 'Shape: Ellipse',
      L: 'Shape: Line',
      B: 'Redact: Pixelate or blur',
      M: 'Redact: Solid',
      Z: 'Magnify',
      C: 'Crop',
    });
  });
});
