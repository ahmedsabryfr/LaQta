// Sticky/fixed conversion is what lets full-page stitching avoid repeated headers. Restoration
// must put every inline style back exactly, or the user's page is left altered. These tests use
// a minimal fake DOM (no jsdom in the project).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convertStickyElements, restoreConvertedElements } from '@/content/sticky';

class FakeStyle {
  private props = new Map<string, { value: string; priority: string }>();
  constructor(initial: Record<string, string | [string, string]> = {}) {
    for (const [k, v] of Object.entries(initial)) {
      const [value, priority] = Array.isArray(v) ? v : [v, ''];
      this.props.set(k, { value, priority });
    }
  }
  setProperty(name: string, value: string, priority = '') {
    this.props.set(name, { value, priority });
  }
  getPropertyValue(name: string) {
    return this.props.get(name)?.value ?? '';
  }
  getPropertyPriority(name: string) {
    return this.props.get(name)?.priority ?? '';
  }
  removeProperty(name: string) {
    this.props.delete(name);
  }
  snapshot() {
    return Object.fromEntries([...this.props].map(([k, v]) => [k, [v.value, v.priority]]));
  }
}

interface FakeEl {
  dataset: Record<string, string | undefined>;
  style: FakeStyle;
  computed: Record<string, string>;
  removeAttribute: (name: string) => void;
}

let elements: FakeEl[];

const el = (
  computed: Record<string, string>,
  inline: Record<string, string | [string, string]> = {}
): FakeEl => {
  const e: FakeEl = {
    dataset: {},
    style: new FakeStyle(inline),
    computed: {
      position: 'static',
      top: 'auto',
      right: 'auto',
      bottom: 'auto',
      left: 'auto',
      ...computed,
    },
    removeAttribute(name) {
      if (name === 'data-l-sticky-id') delete e.dataset.lStickyId;
    },
  };
  elements.push(e);
  return e;
};

beforeEach(() => {
  elements = [];
  vi.stubGlobal('document', {
    querySelectorAll: () => elements,
    querySelector: (selector: string) => {
      const id = /data-l-sticky-id="(.*)"/.exec(selector)?.[1];
      return elements.find((e) => e.dataset.lStickyId === id) ?? null;
    },
  });
  vi.stubGlobal('window', { getComputedStyle: (e: FakeEl) => e.computed });
});
afterEach(() => vi.unstubAllGlobals());

describe('convertStickyElements', () => {
  it('leaves static and relative elements alone', () => {
    const a = el({ position: 'static' });
    const b = el({ position: 'relative' });
    expect(convertStickyElements()).toEqual([]);
    expect(a.style.snapshot()).toEqual({});
    expect(b.dataset.lStickyId).toBeUndefined();
  });

  it('turns fixed elements absolute while pinning their resolved offsets', () => {
    const header = el({ position: 'fixed', top: '0px', left: '0px', right: '0px' });
    const converted = convertStickyElements();
    expect(converted).toHaveLength(1);
    expect(header.style.getPropertyValue('position')).toBe('absolute');
    expect(header.style.getPropertyPriority('position')).toBe('important');
    expect(header.style.getPropertyValue('top')).toBe('0px');
    expect(header.style.getPropertyValue('bottom')).toBe(''); // auto offsets are not pinned
    expect(header.dataset.lStickyId).toBe(converted[0].id);
  });

  it('turns sticky elements static and clears their inline offsets', () => {
    const nav = el({ position: 'sticky', top: '10px' }, { top: '10px' });
    convertStickyElements();
    expect(nav.style.getPropertyValue('position')).toBe('static');
    expect(nav.style.getPropertyValue('top')).toBe('');
  });

  it('records only the properties it touches, with their original priority', () => {
    el({ position: 'fixed', bottom: '5px' }, { bottom: ['5px', 'important'] });
    const [item] = convertStickyElements();
    expect(Object.keys(item.originalStyles).sort()).toEqual(['bottom', 'position']);
    expect(item.originalStyles.bottom).toEqual({ value: '5px', priority: 'important' });
    expect(item.originalStyles.position).toEqual({ value: '', priority: '' });
  });

  it('reuses an existing id so a double conversion cannot orphan an element', () => {
    const e = el({ position: 'fixed', top: '0px' });
    e.dataset.lStickyId = 'existing';
    expect(convertStickyElements()[0].id).toBe('existing');
  });

  it('gives each converted element a distinct id', () => {
    el({ position: 'fixed', top: '0px' });
    el({ position: 'sticky' });
    const ids = convertStickyElements().map((c) => c.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('restoreConvertedElements', () => {
  it('restores inline styles exactly after a fixed element round trip', () => {
    const e = el({ position: 'fixed', top: '0px', left: '8px' }, { left: ['8px', 'important'] });
    const before = e.style.snapshot();
    const converted = convertStickyElements();
    expect(e.style.snapshot()).not.toEqual(before);
    restoreConvertedElements(converted);
    expect(e.style.snapshot()).toEqual(before);
    expect(e.dataset.lStickyId).toBeUndefined();
  });

  it('restores a sticky element that had inline offsets', () => {
    const e = el(
      { position: 'sticky', top: '12px' },
      { position: 'sticky', top: ['12px', 'important'] }
    );
    const before = e.style.snapshot();
    restoreConvertedElements(convertStickyElements());
    expect(e.style.snapshot()).toEqual(before);
  });

  it('removes properties that were not set inline originally', () => {
    const e = el({ position: 'fixed', top: '0px' });
    restoreConvertedElements(convertStickyElements());
    expect(e.style.snapshot()).toEqual({});
  });

  it('skips elements that no longer exist, and tolerates null / garbage input', () => {
    el({ position: 'fixed', top: '0px' });
    const converted = convertStickyElements();
    elements.length = 0;
    expect(() => restoreConvertedElements(converted)).not.toThrow();
    expect(() => restoreConvertedElements(null)).not.toThrow();
    expect(() => restoreConvertedElements(undefined)).not.toThrow();
    expect(() => restoreConvertedElements('x' as never)).not.toThrow();
  });

  it('is idempotent', () => {
    const e = el({ position: 'fixed', top: '0px' }, { color: 'red' });
    const converted = convertStickyElements();
    restoreConvertedElements(converted);
    const once = e.style.snapshot();
    restoreConvertedElements(converted);
    expect(e.style.snapshot()).toEqual(once);
  });

  it('tolerates an entry without originalStyles', () => {
    const e = el({ position: 'fixed', top: '0px' });
    e.dataset.lStickyId = 'x';
    expect(() => restoreConvertedElements([{ id: 'x' } as never])).not.toThrow();
    expect(e.dataset.lStickyId).toBeUndefined();
  });
});

describe('tracked conversion (convertedElements)', () => {
  it('restores tracked elements even when the caller lost the list', async () => {
    const { convertAndTrackStickyElements, restoreTrackedAndExplicit } =
      await import('@/content/convertedElements');
    const e = el({ position: 'fixed', top: '0px' });
    convertAndTrackStickyElements(); // background timed out and never got this list
    restoreTrackedAndExplicit(undefined);
    expect(e.style.snapshot()).toEqual({});
  });

  it('restoreTrackedIfAny keeps the list so a later full restore still works', async () => {
    const { convertAndTrackStickyElements, restoreTrackedAndExplicit, restoreTrackedIfAny } =
      await import('@/content/convertedElements');
    const e = el({ position: 'fixed', top: '0px' });
    convertAndTrackStickyElements();
    restoreTrackedIfAny();
    expect(e.style.snapshot()).toEqual({});
    // simulate the page converting it again before the final restore
    e.dataset.lStickyId = e.dataset.lStickyId ?? 'again';
    restoreTrackedAndExplicit(undefined);
    expect(e.style.snapshot()).toEqual({});
  });

  it('applies an explicit list for elements the content script no longer tracks', async () => {
    const { restoreTrackedAndExplicit } = await import('@/content/convertedElements');
    const e = el({ position: 'fixed', top: '0px' });
    const explicit = convertStickyElements();
    restoreTrackedAndExplicit(explicit);
    expect(e.style.snapshot()).toEqual({});
  });
});
