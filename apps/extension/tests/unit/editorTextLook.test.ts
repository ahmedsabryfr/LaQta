import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  FONT_GROUPS,
  MONO_FONT,
  getTextLook,
  getTextLookCss,
  layoutText,
} from '@/pages/editor/utils/textLook';

// Node has no canvas: measure every character as half the font size.
beforeAll(() => {
  const context = {
    font: '16px x',
    measureText(text: string) {
      const size = Number.parseFloat(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? '16');
      return { width: text.length * size * 0.5 };
    },
  };
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => context }),
  });
});
afterAll(() => vi.unstubAllGlobals());

const base = { ink: '#ef4444', fontFamily: 'Poppins', fontSize: 20 };

describe('text presets', () => {
  it('Halo outlines the glyphs in the contrasting ink', () => {
    expect(getTextLook({ ...base, style: 'halo' }).halo).toEqual({ color: '#ffffff', width: 4 });
    expect(getTextLook({ ...base, ink: '#fde047', style: 'halo' }).halo?.color).toBe('#0f172a');
  });

  it('Label puts contrasting text on a tag of the ink', () => {
    const look = getTextLook({ ...base, style: 'label' });
    expect(look.box?.fill).toBe('#ef4444');
    expect(look.textColor).toBe('#ffffff');
    expect(look.halo).toBeNull();
  });

  it('Note is a light card with dark text', () => {
    const look = getTextLook({ ...base, style: 'note' });
    expect(look.box?.shadow).not.toBeNull();
    expect(look.textColor).not.toBe('#ef4444');
  });

  it('Key is always monospace on a key cap', () => {
    const look = getTextLook({ ...base, style: 'key' });
    expect(look.fontFamily).toBe(MONO_FONT);
    expect(look.box?.base).not.toBeNull();
  });

  it('Plain is just the ink', () => {
    const look = getTextLook({ ...base, style: 'plain' });
    expect(look).toMatchObject({ textColor: '#ef4444', halo: null, box: null });
  });

  it('offers the bundled monospace font in its own group', () => {
    expect(FONT_GROUPS.find((group) => group.label === 'Mono')?.fonts).toEqual([MONO_FONT]);
  });
});

describe('layoutText', () => {
  const input = {
    text: 'Hello',
    x: 10,
    fontSize: 20,
    fontFamily: 'Poppins',
    style: 'label' as const,
    ink: '#ef4444',
  };

  it('hugs auto-width text and pads the box around it', () => {
    const layout = layoutText(input, 1000);
    expect(layout.textWidth).toBe(51);
    const box = layout.box!;
    expect(box.x).toBeCloseTo(-7.6);
    expect(box.y).toBeCloseTo(-2.8);
    expect(box.width).toBeCloseTo(51 + 15.2);
    expect(box.height).toBeCloseTo(26 + 5.6);
    expect(layout.wrapsAtEdge).toBe(false);
  });

  it('wraps at the image edge instead of running off it', () => {
    const layout = layoutText({ ...input, text: 'Hello there world', style: 'plain' }, 100);
    expect(layout.wrapsAtEdge).toBe(true);
    expect(layout.textWidth).toBeLessThanOrEqual(91);
    expect(layout.textHeight).toBeGreaterThan(26);
  });

  it('keeps the width a resized text was given', () => {
    const layout = layoutText({ ...input, autoWidth: false, width: 150 }, 1000);
    expect(layout.textWidth).toBe(150);
  });

  it('keeps the editor CSS in step with bold, alignment and halo', () => {
    const look = getTextLook({ ...base, style: 'halo', fontWeight: 'bold' });
    const css = getTextLookCss(look, 'center');
    expect(css.fontWeight).toBe('700');
    expect(css.textAlign).toBe('center');
    expect(css.webkitTextStroke).toBe('4px #ffffff');
    expect(css.paintOrder).toBe('stroke fill');
  });
});
