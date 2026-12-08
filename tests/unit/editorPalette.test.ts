import { describe, expect, it } from 'vitest';
import {
  PALETTE_MAX,
  addPaletteColor,
  canAddPaletteColor,
  normalizePalette,
  normalizePaletteColor,
  removePaletteColor,
} from '@/pages/editor/utils/palette';
import {
  EDITOR_SETTINGS_STORAGE_KEY,
  readStoredEditorSettings,
} from '@/pages/editor/store/editorSettingsStore';

describe('saved palette', () => {
  it('keeps only #rrggbb colours, lower-cased', () => {
    expect(normalizePaletteColor('#AABBCC')).toBe('#aabbcc');
    expect(normalizePaletteColor(' #0f172a ')).toBe('#0f172a');
    expect(normalizePaletteColor('#abc')).toBeNull();
    expect(normalizePaletteColor('red')).toBeNull();
    expect(normalizePaletteColor(12)).toBeNull();
  });

  it('reads a stored palette without junk, repeats or overflow, in order', () => {
    expect(normalizePalette(undefined)).toEqual([]);
    expect(normalizePalette('#ffffff')).toEqual([]);
    expect(normalizePalette(['#FF0000', 'nope', '#ff0000', null, '#00ff00'])).toEqual([
      '#ff0000',
      '#00ff00',
    ]);
    const many = Array.from(
      { length: PALETTE_MAX + 5 },
      (_, i) => `#0000${i.toString(16).padStart(2, '0')}`
    );
    const read = normalizePalette(many);
    expect(read).toHaveLength(PALETTE_MAX);
    expect(read[0]).toBe('#000000');
  });

  it('adds a colour once, at the end, and only while there is room', () => {
    expect(addPaletteColor([], '#FF0000')).toEqual(['#ff0000']);
    expect(addPaletteColor(['#ff0000'], '#ff0000')).toEqual(['#ff0000']);
    expect(addPaletteColor(['#ff0000'], 'bad')).toEqual(['#ff0000']);
    expect(addPaletteColor(['#ff0000'], '#00ff00')).toEqual(['#ff0000', '#00ff00']);
    const full = normalizePalette(
      Array.from({ length: PALETTE_MAX }, (_, i) => `#1100${i.toString(16).padStart(2, '0')}`)
    );
    expect(canAddPaletteColor(full, '#123456')).toBe(false);
    expect(addPaletteColor(full, '#123456')).toEqual(full);
    expect(canAddPaletteColor(['#ff0000'], '#FF0000')).toBe(false);
  });

  it('removes a colour whatever its case', () => {
    expect(removePaletteColor(['#ff0000', '#00ff00'], '#FF0000')).toEqual(['#00ff00']);
    expect(removePaletteColor(['#ff0000'], '#0000ff')).toEqual(['#ff0000']);
  });

  it('is stored with the editor settings under the old key', () => {
    expect(EDITOR_SETTINGS_STORAGE_KEY).toBe('laqta-annotator-settings-v1');
    const { settings, needsWrite } = readStoredEditorSettings({
      toolStyles: {},
      view: { showMinimap: true },
      palette: ['#4F46E5', 'junk', '#4f46e5', '#F59E0B'],
    });
    expect(needsWrite).toBe(false);
    expect(settings.palette).toEqual(['#4f46e5', '#f59e0b']);
  });

  it('starts empty for records saved before the palette existed', () => {
    const { settings } = readStoredEditorSettings({ toolStyles: {}, view: {} });
    expect(settings.palette).toEqual([]);
    expect(readStoredEditorSettings(undefined).settings.palette).toEqual([]);
  });
});
