import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  DEFAULT_TOOL_STYLES,
  SIZE_SCALES,
  STYLED_TOOLS,
  getSizePresetIndex,
  getVisibleStyleFields,
  mergeToolStyle,
  normalizeToolStyles,
  resolveShapeStyle,
  shapeUpdateFromStyle,
  styleFromShape,
} from '@/pages/editor/utils/toolStyles';
import {
  EDITOR_SETTINGS_STORAGE_KEY,
  readStoredEditorSettings,
} from '@/pages/editor/store/editorSettingsStore';

describe('per-tool style defaults', () => {
  it('gives every styled tool its own complete style', () => {
    for (const tool of STYLED_TOOLS) {
      expect(DEFAULT_TOOL_STYLES[tool]).toBeDefined();
      expect(typeof DEFAULT_TOOL_STYLES[tool].color).toBe('string');
    }
  });

  it('keeps the highlighter on a marker colour and Cover on its own colour', () => {
    expect(DEFAULT_TOOL_STYLES.highlighter.color).toBe('#fde047');
    expect(DEFAULT_TOOL_STYLES.highlighter.highlighterMode).toBe('line');
    expect(DEFAULT_TOOL_STYLES.highlighter.markerTone).toBe('auto');
    expect(DEFAULT_TOOL_STYLES.cover.color).not.toBe(DEFAULT_TOOL_STYLES.rect.color);
  });

  it('size presets sit inside their allowed range', () => {
    for (const scale of Object.values(SIZE_SCALES)) {
      for (const preset of scale.presets) {
        expect(preset).toBeGreaterThanOrEqual(scale.min);
        expect(preset).toBeLessThanOrEqual(scale.max);
      }
    }
  });
});

describe('normalizeToolStyles (stored record migration)', () => {
  it('starts from the defaults when nothing was stored (records from before per-tool styles)', () => {
    expect(normalizeToolStyles(undefined)).toEqual(DEFAULT_TOOL_STYLES);
    expect(normalizeToolStyles(null)).toEqual(DEFAULT_TOOL_STYLES);
    expect(normalizeToolStyles('broken')).toEqual(DEFAULT_TOOL_STYLES);
  });

  it('keeps valid fields and falls back field by field', () => {
    const styles = normalizeToolStyles({
      rect: { color: '#00FF00', size: 10, opacity: 7, cornerRadius: 'round' },
      text: { size: 1000, fontFamily: '  ' },
      blur: { blurStyle: 'smudge', size: 40 },
      spotlight: { dimOpacity: 0.1 },
      unknownTool: { color: '#000000' },
    });
    expect(styles.rect.color).toBe('#00ff00');
    expect(styles.rect.size).toBe(10);
    expect(styles.rect.opacity).toBe(1);
    expect(styles.rect.cornerRadius).toBe(DEFAULT_TOOL_STYLES.rect.cornerRadius);
    expect(styles.text.size).toBe(SIZE_SCALES.font.max);
    expect(styles.text.fontFamily).toBe(DEFAULT_TOOL_STYLES.text.fontFamily);
    expect(styles.blur.blurStyle).toBe('gaussian');
    expect(styles.blur.size).toBe(40);
    expect(styles.spotlight.dimOpacity).toBe(0.3);
    expect(styles).not.toHaveProperty('unknownTool');
  });

  it('rejects colours that are not six-digit hex', () => {
    const styles = normalizeToolStyles({ pen: { color: 'red' }, arrow: { color: '#abc' } });
    expect(styles.pen.color).toBe(DEFAULT_TOOL_STYLES.pen.color);
    expect(styles.arrow.color).toBe(DEFAULT_TOOL_STYLES.arrow.color);
  });
});

describe('mergeToolStyle', () => {
  it('changes only the named tool', () => {
    const next = mergeToolStyle(DEFAULT_TOOL_STYLES, 'arrow', { color: '#123456', size: 6 });
    expect(next.arrow.color).toBe('#123456');
    expect(next.arrow.size).toBe(6);
    expect(next.rect).toEqual(DEFAULT_TOOL_STYLES.rect);
    expect(next.pen).toEqual(DEFAULT_TOOL_STYLES.pen);
  });

  it('clamps a size to the tool range', () => {
    expect(mergeToolStyle(DEFAULT_TOOL_STYLES, 'pen', { size: 500 }).pen.size).toBe(
      SIZE_SCALES.stroke.max
    );
  });
});

describe('getVisibleStyleFields', () => {
  it('shows marker width only for the freehand highlighter', () => {
    const line = { ...DEFAULT_TOOL_STYLES.highlighter, highlighterMode: 'line' as const };
    const freehand = { ...DEFAULT_TOOL_STYLES.highlighter, highlighterMode: 'freehand' as const };
    expect(getVisibleStyleFields('highlighter', line)).not.toContain('size');
    expect(getVisibleStyleFields('highlighter', freehand)).toContain('size');
  });

  it('offers the highlight mode and step label for the next shape only', () => {
    const highlighter = DEFAULT_TOOL_STYLES.highlighter;
    expect(getVisibleStyleFields('highlighter', highlighter, 'tool')).toContain('highlighterMode');
    expect(getVisibleStyleFields('highlighter', highlighter, 'shape')).not.toContain(
      'highlighterMode'
    );
    expect(getVisibleStyleFields('callout', DEFAULT_TOOL_STYLES.callout, 'tool')).toContain(
      'stepLabel'
    );
    expect(getVisibleStyleFields('callout', DEFAULT_TOOL_STYLES.callout, 'shape')).not.toContain(
      'stepLabel'
    );
  });

  it('hides the font for Key text, which is always monospace, and Dim for a blur-only spotlight', () => {
    const key = { ...DEFAULT_TOOL_STYLES.text, textStyle: 'key' as const };
    expect(getVisibleStyleFields('text', DEFAULT_TOOL_STYLES.text)).toContain('fontFamily');
    expect(getVisibleStyleFields('text', key)).not.toContain('fontFamily');
    const blur = { ...DEFAULT_TOOL_STYLES.spotlight, spotlightEffect: 'blur' as const };
    expect(getVisibleStyleFields('spotlight', blur)).not.toContain('dimOpacity');
  });

  it('never offers opacity or size for Cover', () => {
    const fields = getVisibleStyleFields('cover', DEFAULT_TOOL_STYLES.cover);
    expect(fields).not.toContain('opacity');
    expect(fields).not.toContain('size');
  });
});

describe('getSizePresetIndex', () => {
  it('maps S/M/L/XL and reports custom sizes as null', () => {
    expect(getSizePresetIndex('stroke', 2)).toBe(0);
    expect(getSizePresetIndex('stroke', 10)).toBe(3);
    expect(getSizePresetIndex('stroke', 5)).toBeNull();
  });
});

describe('shape styles', () => {
  const rect = {
    id: 'r',
    type: 'rect',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    stroke: '#00ff00',
    strokeWidth: 12,
    opacity: 0.5,
    cornerRadius: 0,
  } as AnnotationShape;

  it('reads a shape in 1x units', () => {
    expect(styleFromShape(rect, 2)).toEqual({
      color: '#00ff00',
      size: 6,
      shapeFill: 'none',
      cornerRadius: 0,
      opacity: 0.5,
    });
  });

  it('shows the shape values over the tool defaults', () => {
    const style = resolveShapeStyle(rect, DEFAULT_TOOL_STYLES, 2);
    expect(style.color).toBe('#00ff00');
    expect(style.arrowStyle).toBe(DEFAULT_TOOL_STYLES.rect.arrowStyle);
  });

  it('writes a size change in image pixels', () => {
    const current = resolveShapeStyle(rect, DEFAULT_TOOL_STYLES, 2);
    expect(shapeUpdateFromStyle(rect, { size: 10 }, 2, current)).toEqual({ strokeWidth: 20 });
  });

  it('ignores changes that do not apply to the shape', () => {
    const cover = {
      id: 'c',
      type: 'cover',
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      fill: '#ffffff',
      opacity: 1,
    } as AnnotationShape;
    const current = resolveShapeStyle(cover, DEFAULT_TOOL_STYLES, 1);
    expect(shapeUpdateFromStyle(cover, { opacity: 0.2 }, 1, current)).toBeNull();
  });

  it('recolours a highlight and switches its marker tone, but never its mode', () => {
    const line = {
      id: 'h',
      type: 'highlighter',
      mode: 'line',
      x: 10,
      y: 20,
      width: 100,
      height: 30,
      color: '#fde047',
      blend: 'multiply',
    } as AnnotationShape;
    const current = resolveShapeStyle(line, DEFAULT_TOOL_STYLES, 1);
    expect(current.markerTone).toBe('light');
    expect(shapeUpdateFromStyle(line, { color: '#86efac' }, 1, current)).toEqual({
      color: '#86efac',
    });
    expect(shapeUpdateFromStyle(line, { markerTone: 'dark' }, 1, current)).toEqual({
      blend: 'lighten',
    });
    expect(shapeUpdateFromStyle(line, { highlighterMode: 'box' }, 1, current)).toBeNull();
  });

  it('maps the old tool settings to the new ones', () => {
    const styles = normalizeToolStyles({
      highlighter: { highlighterMode: 'chisel', color: '#facc15' },
      text: { textStyle: 'shadow' },
    });
    expect(styles.highlighter.highlighterMode).toBe('freehand');
    expect(styles.text.textStyle).toBe('halo');
    expect(
      normalizeToolStyles({ highlighter: { highlighterMode: 'rect' } }).highlighter.highlighterMode
    ).toBe('line');
    expect(normalizeToolStyles({ text: { textStyle: 'plate' } }).text.textStyle).toBe('label');
  });
});

describe('readStoredEditorSettings', () => {
  it('uses the same storage key as before the rename', () => {
    expect(EDITOR_SETTINGS_STORAGE_KEY).toBe('laqta-annotator-settings-v1');
  });

  it('drops the old export preferences and keeps the rest', () => {
    const { settings, needsWrite } = readStoredEditorSettings({
      exportPreferences: { imageFormat: 'jpeg', frameExportSettings: { frameEnabled: false } },
      toolStyles: { pen: { color: '#0000ff' } },
      view: { showMinimap: false },
      updatedAt: 1,
    });
    // Rewritten without them: output settings now come from Settings → Output only.
    expect(needsWrite).toBe(true);
    expect(settings).not.toHaveProperty('exportPreferences');
    expect(settings.toolStyles.pen.color).toBe('#0000ff');
    expect(settings.view.showMinimap).toBe(false);
  });

  it('fills in a record that only held export preferences', () => {
    const { settings, needsWrite } = readStoredEditorSettings({
      exportPreferences: { imageFormat: 'jpeg' },
      updatedAt: 1,
    });
    expect(needsWrite).toBe(true);
    expect(settings.toolStyles).toEqual(DEFAULT_TOOL_STYLES);
    expect(settings.view.showMinimap).toBe(true);
  });

  it('reads a current record without rewriting it', () => {
    const { settings, needsWrite } = readStoredEditorSettings({
      toolStyles: { pen: { color: '#0000ff' } },
      view: { showMinimap: false },
    });
    expect(needsWrite).toBe(false);
    expect(settings.toolStyles.pen.color).toBe('#0000ff');
    expect(settings.toolStyles.rect).toEqual(DEFAULT_TOOL_STYLES.rect);
    expect(settings.view.showMinimap).toBe(false);
  });

  it('starts from defaults on first run', () => {
    const { settings, needsWrite } = readStoredEditorSettings(undefined);
    expect(needsWrite).toBe(true);
    expect(settings.toolStyles).toEqual(DEFAULT_TOOL_STYLES);
  });
});

describe('Shape tool family', () => {
  it('shares colour, size, opacity and fill between rectangle, ellipse and line', () => {
    const next = mergeToolStyle(DEFAULT_TOOL_STYLES, 'circle', {
      color: '#123456',
      size: 8,
      shapeFill: 'tint',
    });
    for (const tool of ['rect', 'circle', 'line'] as const) {
      expect(next[tool].color).toBe('#123456');
      expect(next[tool].size).toBe(8);
      expect(next[tool].shapeFill).toBe('tint');
    }
    expect(next.arrow).toEqual(DEFAULT_TOOL_STYLES.arrow);
  });

  it('keeps corners on the rectangle only', () => {
    const next = mergeToolStyle(DEFAULT_TOOL_STYLES, 'rect', { cornerRadius: 40 });
    expect(next.rect.cornerRadius).toBe(40);
    expect(next.circle).toEqual(DEFAULT_TOOL_STYLES.circle);
  });

  it('lines up a stored ellipse style with the rectangle on load', () => {
    const styles = normalizeToolStyles({
      rect: { color: '#00ff00', size: 6 },
      circle: { color: '#ff0000', size: 2 },
    });
    expect(styles.circle.color).toBe('#00ff00');
    expect(styles.circle.size).toBe(6);
    expect(styles.line.color).toBe('#00ff00');
  });

  it('rejects an unknown fill', () => {
    expect(normalizeToolStyles({ rect: { shapeFill: 'striped' } }).rect.shapeFill).toBe('none');
  });

  it('reads and writes a shape fill', () => {
    const ellipse = {
      id: 'e',
      type: 'circle',
      x: 50,
      y: 50,
      radius: 20,
      radiusY: 10,
      stroke: '#ff0000',
      strokeWidth: 4,
      fill: 'solid',
    } as AnnotationShape;
    expect(styleFromShape(ellipse, 1).shapeFill).toBe('solid');
    const current = resolveShapeStyle(ellipse, DEFAULT_TOOL_STYLES, 1);
    expect(shapeUpdateFromStyle(ellipse, { shapeFill: 'none' }, 1, current)).toEqual({
      fill: undefined,
    });
    expect(shapeUpdateFromStyle(ellipse, { shapeFill: 'tint' }, 1, current)).toEqual({
      fill: 'tint',
    });
  });
});

describe('step sizes', () => {
  it('offers S/M/L/XL badge radii with M as the default', () => {
    expect(SIZE_SCALES.step.presets).toEqual([13, 18, 24, 32]);
    expect(DEFAULT_TOOL_STYLES.callout.size).toBe(18);
    expect(getSizePresetIndex('step', 18)).toBe(1);
  });

  it('reads the old shared stroke size on a stored step style as the default badge', () => {
    expect(normalizeToolStyles({ callout: { size: 4 } }).callout.size).toBe(18);
    expect(normalizeToolStyles({ callout: { size: 24 } }).callout.size).toBe(24);
    expect(normalizeToolStyles({ callout: { size: 500 } }).callout.size).toBe(SIZE_SCALES.step.max);
  });

  it('reads and resizes a step in 1x units', () => {
    const step = {
      id: 's',
      type: 'callout',
      x: 10,
      y: 10,
      number: 1,
      fill: '#ff0000',
      radius: 36,
    } as AnnotationShape;
    expect(styleFromShape(step, 2).size).toBe(18);
    const current = resolveShapeStyle(step, DEFAULT_TOOL_STYLES, 2);
    expect(shapeUpdateFromStyle(step, { size: 32 }, 2, current)).toEqual({ radius: 64 });
  });

  it('offers the size on the Step tool and on a selected step', () => {
    expect(getVisibleStyleFields('callout', DEFAULT_TOOL_STYLES.callout, 'tool')).toContain('size');
    expect(getVisibleStyleFields('callout', DEFAULT_TOOL_STYLES.callout, 'shape')).toContain(
      'size'
    );
  });
});

describe('magnify style', () => {
  it('clamps a stored zoom and rejects an unknown frame', () => {
    const styles = normalizeToolStyles({ magnify: { magnifyZoom: 40, magnifyFrame: 'hex' } });
    expect(styles.magnify.magnifyZoom).toBe(8);
    expect(styles.magnify.magnifyFrame).toBe('circle');
    expect(styles.magnify.magnifyConnector).toBe(true);
  });

  it('writes zoom, frame and connector onto a selected magnifier', () => {
    const loupe = {
      id: 'm',
      type: 'magnify',
      x: 100,
      y: 100,
      radius: 40,
      sourceX: 20,
      sourceY: 20,
      zoom: 2,
      frame: 'circle',
      stroke: '#ffffff',
      strokeWidth: 3,
      connector: true,
    } as AnnotationShape;
    const current = resolveShapeStyle(loupe, DEFAULT_TOOL_STYLES, 1);
    expect(current.magnifyZoom).toBe(2);
    expect(
      shapeUpdateFromStyle(
        loupe,
        { magnifyZoom: 3, magnifyFrame: 'rounded', magnifyConnector: false },
        1,
        current
      )
    ).toEqual({ zoom: 3, frame: 'rounded', connector: false });
  });
});
