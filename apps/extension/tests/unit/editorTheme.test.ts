import { describe, expect, it } from 'vitest';
import { resolveTheme } from '@/shared/theme';
import { applyDocumentTheme } from '@/pages/editor/utils/editorTheme';

const makeRoot = () => {
  const classes = new Set<string>();
  return {
    classes,
    classList: {
      toggle: (token: string, force?: boolean) => {
        if (force ?? !classes.has(token)) classes.add(token);
        else classes.delete(token);
      },
    },
    style: { colorScheme: '' },
  };
};

describe('editor theme', () => {
  it('resolves the saved choice, with System following the OS', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme(undefined, true)).toBe('dark');
  });

  it('puts the dark class and color-scheme on the root, and takes them off again', () => {
    const root = makeRoot();
    applyDocumentTheme(root, 'dark');
    expect(root.classes.has('dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
    applyDocumentTheme(root, 'light');
    expect(root.classes.has('dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');
  });
});
