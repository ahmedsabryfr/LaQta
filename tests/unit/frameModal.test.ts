import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import FrameBackgroundModal from '@/ui/components/FrameBackgroundModal';
import {
  applyPaddingChoice,
  describeFrameDraft,
  framePreviewSettings,
  paddingChoiceOf,
  type FrameDraft,
} from '@/ui/components/frame-modal/frameDraft';
import { nextRovingIndex } from '@/ui/components/frame-modal/keyboard';
import { DEFAULT_FRAME_CUSTOM_BACKGROUND } from '@/types/settings';

const DRAFT: FrameDraft = {
  backgroundPreset: 'dawn',
  customBackground: DEFAULT_FRAME_CUSTOM_BACKGROUND,
  paddingEnabled: true,
  padding: 64,
  windowStyle: 'inset',
  theme: 'light',
};

const render = (overrides: Partial<FrameDraft> & { open?: boolean } = {}) =>
  renderToStaticMarkup(
    createElement(FrameBackgroundModal, {
      open: true,
      ...DRAFT,
      ...overrides,
      onClose: () => {},
      onSave: () => {},
    })
  );

const count = (html: string, needle: string) => html.split(needle).length - 1;

/** The markup of the radio group whose opening tag contains `attribute`. */
const radioGroup = (html: string, attribute: string) => {
  const start = html.indexOf(`role="radiogroup" ${attribute}`);
  expect(start).toBeGreaterThan(-1);
  const rest = html.slice(start);
  return rest.slice(0, rest.indexOf('</button></div>') + '</button></div>'.length);
};

describe('nextRovingIndex', () => {
  it('moves along a row and wraps', () => {
    expect(nextRovingIndex('ArrowRight', 0, 3)).toBe(1);
    expect(nextRovingIndex('ArrowRight', 2, 3)).toBe(0);
    expect(nextRovingIndex('ArrowLeft', 0, 3)).toBe(2);
    expect(nextRovingIndex('ArrowDown', 1, 3)).toBe(2);
    expect(nextRovingIndex('ArrowUp', 1, 3)).toBe(0);
  });

  it('jumps to the ends on Home and End', () => {
    expect(nextRovingIndex('Home', 4, 10)).toBe(0);
    expect(nextRovingIndex('End', 4, 10)).toBe(9);
  });

  it('ignores the other axis for a horizontal tab list', () => {
    expect(nextRovingIndex('ArrowDown', 0, 3, { orientation: 'horizontal' })).toBeNull();
    expect(nextRovingIndex('ArrowRight', 0, 3, { orientation: 'horizontal' })).toBe(1);
    expect(nextRovingIndex('ArrowRight', 0, 3, { orientation: 'vertical' })).toBeNull();
  });

  it('moves a grid by rows and stops at the edges', () => {
    expect(nextRovingIndex('ArrowDown', 1, 10, { columns: 3 })).toBe(4);
    expect(nextRovingIndex('ArrowDown', 8, 10, { columns: 3 })).toBe(8);
    expect(nextRovingIndex('ArrowUp', 1, 10, { columns: 3 })).toBe(1);
  });

  it('does not wrap when told not to', () => {
    expect(nextRovingIndex('ArrowRight', 2, 3, { wrap: false })).toBe(2);
    expect(nextRovingIndex('ArrowLeft', 0, 3, { wrap: false })).toBe(0);
  });

  it('ignores other keys and empty groups', () => {
    expect(nextRovingIndex('Enter', 0, 3)).toBeNull();
    expect(nextRovingIndex('ArrowRight', 0, 0)).toBeNull();
  });
});

describe('frame draft helpers', () => {
  it('describes the background, window and padding', () => {
    expect(describeFrameDraft(DRAFT)).toBe('Dawn · Inset light window · 64px padding');
    expect(
      describeFrameDraft({
        ...DRAFT,
        backgroundPreset: 'custom',
        windowStyle: 'flat',
        theme: 'dark',
        paddingEnabled: false,
      })
    ).toBe('Custom · Flat dark window · no padding');
  });

  it('matches a padding preset only at its exact size', () => {
    expect(paddingChoiceOf(DRAFT)).toBe('64');
    expect(paddingChoiceOf({ ...DRAFT, padding: 32 })).toBe('32');
    expect(paddingChoiceOf({ ...DRAFT, padding: 96 })).toBe('96');
    expect(paddingChoiceOf({ ...DRAFT, padding: 40 })).toBeNull();
    expect(paddingChoiceOf({ ...DRAFT, padding: 0 })).toBeNull();
    expect(paddingChoiceOf({ ...DRAFT, paddingEnabled: false, padding: 40 })).toBe('none');
  });

  it('sets the slider value from a preset and turns padding off for None', () => {
    expect(applyPaddingChoice({ ...DRAFT, padding: 40 }, 'none')).toEqual({
      ...DRAFT,
      paddingEnabled: false,
      padding: 40,
    });
    expect(applyPaddingChoice({ ...DRAFT, paddingEnabled: false }, '96')).toEqual({
      ...DRAFT,
      paddingEnabled: true,
      padding: 96,
    });
    expect(paddingChoiceOf(applyPaddingChoice({ ...DRAFT, padding: 40 }, '32'))).toBe('32');
  });

  it('builds full preview settings without a watermark', () => {
    const settings = framePreviewSettings({ ...DRAFT, theme: 'dark', padding: 32 });
    expect(settings.frameEnabled).toBe(true);
    expect(settings.watermarkEnabled).toBe(false);
    expect(settings.theme).toBe('dark');
    expect(settings.padding).toBe(32);
    expect(settings.backgroundPreset).toBe('dawn');
  });
});

describe('FrameBackgroundModal (preview first)', () => {
  it('renders nothing when closed', () => {
    expect(render({ open: false })).toBe('');
  });

  it('is a labelled modal dialog with a close button and a live preview', () => {
    const html = render();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="frame-background-title"');
    expect(html).toContain('Frame style');
    expect(html).toContain('aria-label="Close without saving"');
    expect(html).toContain('aria-label="Preview: Dawn · Inset light window · 64px padding"');
  });

  it('groups the settings in three tabs, Background first', () => {
    const html = render();
    expect(count(html, 'role="tab"')).toBe(3);
    expect(count(html, 'role="tabpanel"')).toBe(3);
    expect(html).toMatch(/id="frame-tab-background"[^>]*aria-selected="true"[^>]*tabindex="0"/);
    expect(html).toMatch(/id="frame-tab-window"[^>]*aria-selected="false"[^>]*tabindex="-1"/);
    expect(html).toMatch(/id="frame-panel-window"[^>]*hidden=""/);
  });

  it('offers every preset and Custom as one radio group with a single tab stop', () => {
    const swatches = radioGroup(render({ backgroundPreset: 'lagoon' }), 'aria-label="Background"');
    expect(count(swatches, 'role="radio"')).toBe(10);
    expect(count(swatches, 'tabindex="0"')).toBe(1);
    expect(swatches).toMatch(
      /aria-checked="true"[^>]*tabindex="0"[^>]*>(?:(?!<\/button>).)*Lagoon<\/span><\/button>/
    );
  });

  it('names every swatch with visible text that is also its accessible name', () => {
    const swatches = radioGroup(render(), 'aria-label="Background"');
    const names = [...swatches.matchAll(/<button[^>]*role="radio"[^>]*>(.*?)<\/button>/g)].map(
      ([, inner]) => inner.replace(/<[^>]+>/g, '')
    );
    expect(names).toEqual([
      'Dawn',
      'Mist',
      'Sorbet',
      'Sage',
      'Aurora',
      'Lagoon',
      'Ember',
      'Midnight',
      'Paper',
      'Custom',
    ]);
    // The visible name is the accessible name: no aria-label overriding it, the swatch is hidden.
    expect(swatches).not.toMatch(/role="radio"[^>]*aria-label=/);
    expect(count(swatches, '<span aria-hidden="true"')).toBe(10);
  });

  it('shows the colour editor only for Custom', () => {
    expect(render()).not.toContain('Your colours');
    const html = render({ backgroundPreset: 'custom' });
    expect(html).toContain('Your colours');
    expect(html).toContain('aria-label="Colour 3 hex"');
    expect(html).toContain('Add colour');
  });

  it('shows window style and colour as radio groups', () => {
    const html = render({ windowStyle: 'flat', theme: 'dark' });
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Flat/);
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Dark/);
  });

  it('offers None, Snug, Roomy and Wide padding presets above the fine-tune slider', () => {
    const group = radioGroup(render(), 'aria-labelledby="frame-padding-label"');
    expect(count(group, 'role="radio"')).toBe(4);
    for (const name of ['None', 'Snug', 'Roomy', 'Wide']) expect(group).toContain(name);
    expect(group).toMatch(/aria-checked="true"[^>]*>.*?Roomy/);
    expect(count(group, 'tabindex="0"')).toBe(1);
    expect(render()).toMatch(/type="range"[^>]*value="64"/);
  });

  it('selects no padding preset for a custom size, keeping one tab stop', () => {
    const html = render({ padding: 40 });
    const group = radioGroup(html, 'aria-labelledby="frame-padding-label"');
    expect(count(group, 'aria-checked="true"')).toBe(0);
    expect(count(group, 'tabindex="0"')).toBe(1);
    expect(html).toMatch(/type="range"[^>]*value="40"/);
    expect(html).not.toMatch(/type="range"[^>]*disabled=""/);
  });

  it('selects None and disables the slider when padding is off', () => {
    const html = render({ paddingEnabled: false, padding: 40 });
    const group = radioGroup(html, 'aria-labelledby="frame-padding-label"');
    expect(group).toMatch(/aria-checked="true"[^>]*>.*?None/);
    expect(html).toMatch(/type="range"[^>]*disabled=""/);
    expect(html).not.toContain('role="switch"');
  });

  it('opens on the saved settings, not the defaults', () => {
    const saved = { colors: ['#123456', '#9128be'], seed: 42 };
    const html = render({
      backgroundPreset: 'custom',
      customBackground: saved,
      windowStyle: 'flat',
      theme: 'dark',
      padding: 32,
    });
    expect(radioGroup(html, 'aria-label="Background"')).toMatch(
      /aria-checked="true"[^>]*>(?:(?!<\/button>).)*Custom<\/span><\/button>/
    );
    expect(html).toContain('value="#123456"');
    expect(html).toContain('value="#9128be"');
    expect(html).not.toContain('value="#ffb38a"');
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Flat/);
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Dark/);
    expect(radioGroup(html, 'aria-labelledby="frame-padding-label"')).toMatch(
      /aria-checked="true"[^>]*>.*?Snug/
    );
  });
});
