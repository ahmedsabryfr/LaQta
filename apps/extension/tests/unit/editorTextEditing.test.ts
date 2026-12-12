import { beforeAll, describe, expect, it } from 'vitest';
import { resolveTextCommit } from '@/pages/editor/utils/textCommit';
import { measureText, TEXT_LINE_HEIGHT } from '@/pages/editor/utils/textMeasure';

describe('resolveTextCommit', () => {
  it('saves typed text, trimmed', () => {
    expect(resolveTextCommit('  Hello \n', true, undefined)).toEqual({
      kind: 'save',
      text: 'Hello',
    });
    expect(resolveTextCommit('New', false, 'Old')).toEqual({ kind: 'save', text: 'New' });
  });

  it('drops a new text left empty without touching history', () => {
    expect(resolveTextCommit('', true, '')).toEqual({ kind: 'discard' });
    expect(resolveTextCommit('  \n ', true, '')).toEqual({ kind: 'discard' });
  });

  it('deletes an existing text that was cleared', () => {
    expect(resolveTextCommit('', false, 'Was here')).toEqual({ kind: 'delete' });
  });

  it('records nothing when an existing text comes back unchanged', () => {
    expect(resolveTextCommit('Same', false, 'Same')).toEqual({ kind: 'unchanged', text: 'Same' });
  });
});

describe('measureText line height', () => {
  beforeAll(() => {
    // A minimal canvas: 10px per character is enough to check heights.
    const context = { font: '', measureText: (text: string) => ({ width: text.length * 10 }) };
    (globalThis as { document?: unknown }).document = {
      createElement: () => ({ getContext: () => context }),
    };
  });

  it('uses the shared line height for every line', () => {
    expect(TEXT_LINE_HEIGHT).toBe(1.3);
    expect(measureText('One', 20, 'Poppins').height).toBe(Math.ceil(20 * TEXT_LINE_HEIGHT));
    expect(measureText('One\nTwo\nThree', 20, 'Poppins').height).toBe(
      Math.ceil(3 * 20 * TEXT_LINE_HEIGHT)
    );
    expect(measureText('', 20, 'Poppins').height).toBe(20 * TEXT_LINE_HEIGHT);
  });

  it('counts wrapped lines at the same height', () => {
    // 'aaaa bbbb cccc' at 10px per character wraps into three lines within 60px.
    expect(measureText('aaaa bbbb cccc', 20, 'Poppins', 60).height).toBe(
      Math.ceil(3 * 20 * TEXT_LINE_HEIGHT)
    );
  });
});
