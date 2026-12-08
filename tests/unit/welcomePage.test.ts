import { describe, expect, it } from 'vitest';
import {
  manifestCommandsToShortcuts,
  splitShortcut,
  hasUnsetShortcuts,
  spokenKey,
  toCaptureShortcuts,
  unsetShortcuts,
} from '@/ui/lib/shortcuts';
import { resolveWelcomeTheme } from '@/pages/welcome/theme';
import manifest from '../../public/manifest.json';

describe('splitShortcut', () => {
  it('splits Windows/Linux shortcuts on +', () => {
    expect(splitShortcut('Ctrl+Shift+S')).toEqual(['Ctrl', 'Shift', 'S']);
  });

  it('splits macOS glyph shortcuts into modifiers and key', () => {
    expect(splitShortcut('⇧⌘S')).toEqual(['⇧', '⌘', 'S']);
    expect(splitShortcut('⌃⌘A')).toEqual(['⌃', '⌘', 'A']);
    expect(splitShortcut('⌥⇧F5')).toEqual(['⌥', '⇧', 'F5']);
  });

  it('returns no keys for an unassigned shortcut', () => {
    expect(splitShortcut('')).toEqual([]);
    expect(splitShortcut(undefined)).toEqual([]);
  });

  it('names macOS glyphs for screen readers', () => {
    expect(['⇧', '⌘', 'S'].map(spokenKey)).toEqual(['Shift', 'Command', 'S']);
  });
});

describe('toCaptureShortcuts', () => {
  it('keeps capture commands in display order and drops others', () => {
    const result = toCaptureShortcuts([
      { name: '_execute_action', shortcut: 'Alt+L' },
      { name: 'fullpage-screenshot', shortcut: '' },
      { name: 'viewport-screenshot', shortcut: 'Ctrl+Shift+V' },
      { name: 'region-screenshot', shortcut: 'Ctrl+Shift+S' },
    ]);
    expect(result).toEqual([
      { name: 'region-screenshot', label: 'Region', keys: ['Ctrl', 'Shift', 'S'] },
      { name: 'viewport-screenshot', label: 'Viewport', keys: ['Ctrl', 'Shift', 'V'] },
      { name: 'fullpage-screenshot', label: 'Full Page', keys: [] },
    ]);
  });

  it('reads the real manifest commands, per platform', () => {
    const commands = manifest.commands as Parameters<typeof manifestCommandsToShortcuts>[0];
    const other = manifestCommandsToShortcuts(commands, false);
    const mac = manifestCommandsToShortcuts(commands, true);
    expect(other.map((s) => [s.label, s.keys.join('+')])).toEqual([
      ['Region', 'Alt+A'],
      ['Viewport', 'Alt+V'],
      ['Element', 'Alt+I'],
      ['Full Page', 'Alt+G'],
    ]);
    expect(mac.map((s) => [s.label, s.keys.join('+')])).toEqual([
      ['Region', 'MacCtrl+Command+A'],
      ['Viewport', 'MacCtrl+Command+V'],
      ['Element', 'MacCtrl+Command+I'],
      ['Full Page', 'MacCtrl+Command+G'],
    ]);
  });
});

describe('unset shortcut detection', () => {
  const set = { name: 'region-screenshot', label: 'Region', keys: ['Alt', 'A'] };
  const unset = { name: 'fullpage-screenshot', label: 'Full Page', keys: [] };

  it('is false while loading, when every command has a key, and for an empty list', () => {
    expect(hasUnsetShortcuts(null)).toBe(false);
    expect(hasUnsetShortcuts([set])).toBe(false);
    expect(hasUnsetShortcuts([])).toBe(false);
  });

  it('flags commands Chrome left without a key', () => {
    expect(hasUnsetShortcuts([set, unset])).toBe(true);
    expect(unsetShortcuts([set, unset])).toEqual([unset]);
  });

  it('treats a blank shortcut string from chrome.commands as not set', () => {
    const shortcuts = toCaptureShortcuts([
      { name: 'region-screenshot', shortcut: 'Alt+A' },
      { name: 'viewport-screenshot', shortcut: '' },
      { name: 'element-screenshot' },
    ]);
    expect(unsetShortcuts(shortcuts).map((s) => s.name)).toEqual([
      'viewport-screenshot',
      'element-screenshot',
    ]);
  });
});

describe('resolveWelcomeTheme', () => {
  it('follows the system when no settings are stored (fresh install)', () => {
    expect(resolveWelcomeTheme(undefined, true)).toBe('dark');
    expect(resolveWelcomeTheme(undefined, false)).toBe('light');
  });

  it('follows the saved theme once settings exist', () => {
    const stored = (theme?: string) => ({ state: { settings: theme ? { theme } : {} } });
    expect(resolveWelcomeTheme(stored('light'), true)).toBe('light');
    expect(resolveWelcomeTheme(stored('dark'), false)).toBe('dark');
    expect(resolveWelcomeTheme(stored('system'), true)).toBe('dark');
    expect(resolveWelcomeTheme(stored('system'), false)).toBe('light');
    // A stored object with no theme follows the system, like the settings default.
    expect(resolveWelcomeTheme(stored(), false)).toBe('light');
    expect(resolveWelcomeTheme(stored(), true)).toBe('dark');
  });
});
