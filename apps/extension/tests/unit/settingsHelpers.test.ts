import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { pickActiveSection } from '@/pages/popup/lib/sectionSpy';
import {
  AFTER_CAPTURE_OPTIONS,
  actionToAfterCapture,
  afterCaptureToAction,
  buildFilenamePreview,
  createDebouncedCommit,
  formatDelay,
  formatDelaySpoken,
  formatHint,
} from '@/pages/popup/lib/settingsHelpers';
import { summarizeShortcuts } from '@/ui/lib/shortcuts';

describe('After a capture mapping', () => {
  it('maps the stored action to the control and back', () => {
    expect(actionToAfterCapture(null)).toBe('ask');
    expect(actionToAfterCapture(undefined)).toBe('ask');
    expect(actionToAfterCapture('download')).toBe('download');
    expect(actionToAfterCapture('copy')).toBe('copy');
    expect(actionToAfterCapture('annotate')).toBe('annotate');

    expect(afterCaptureToAction('ask')).toBeNull();
    expect(afterCaptureToAction('download')).toBe('download');
    expect(afterCaptureToAction('copy')).toBe('copy');
    expect(afterCaptureToAction('annotate')).toBe('annotate');
  });

  it('labels the options Ask / Download / Copy / Edit and round-trips each', () => {
    expect(AFTER_CAPTURE_OPTIONS.map((option) => option.label)).toEqual([
      'Ask',
      'Download',
      'Copy',
      'Edit',
    ]);
    for (const option of AFTER_CAPTURE_OPTIONS) {
      expect(actionToAfterCapture(afterCaptureToAction(option.value))).toBe(option.value);
    }
  });
});

describe('capture delay commit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('commits a keyboard change (no mouseup) once the input goes quiet', () => {
    const commit = vi.fn();
    const debounced = createDebouncedCommit<number>(commit, 300);

    // Three arrow-key presses in a row, as the slider fires onChange for each.
    debounced.schedule(500);
    vi.advanceTimersByTime(100);
    debounced.schedule(600);
    vi.advanceTimersByTime(100);
    debounced.schedule(700);
    expect(commit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith(700);
  });

  it('commits immediately on blur and does not commit twice', () => {
    const commit = vi.fn();
    const debounced = createDebouncedCommit<number>(commit, 300);

    debounced.schedule(900);
    debounced.flush();
    expect(commit).toHaveBeenCalledWith(900);

    vi.advanceTimersByTime(1000);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('does nothing on blur when nothing changed, and cancel drops the pending value', () => {
    const commit = vi.fn();
    const debounced = createDebouncedCommit<number>(commit, 300);

    debounced.flush();
    expect(commit).not.toHaveBeenCalled();

    debounced.schedule(1200);
    debounced.cancel();
    vi.advanceTimersByTime(1000);
    expect(commit).not.toHaveBeenCalled();
  });

  it('formats the readout and the spoken value', () => {
    expect(formatDelay(0)).toBe('0 ms');
    expect(formatDelay(400)).toBe('400 ms');
    expect(formatDelay(1200)).toBe('1.2 s');
    expect(formatDelay(3000)).toBe('3 s');
    expect(formatDelaySpoken(400)).toBe('400 milliseconds');
    expect(formatDelaySpoken(1000)).toBe('1 second');
    expect(formatDelaySpoken(1200)).toBe('1.2 seconds');
  });
});

describe('format hint', () => {
  it('describes PNG as lossless and reads the lossy quality from the constant', () => {
    expect(formatHint('png')).toBe('Lossless. Largest files, sharpest text.');
    expect(formatHint('jpeg')).toBe(`Smaller files. Saved at quality ${DEFAULT_IMAGE_QUALITY}.`);
    expect(formatHint('webp')).toBe(formatHint('jpeg'));
  });
});

describe('filename preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 20, 14, 30, 45));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses the real filename builder with the sample title and the format extension', () => {
    expect(buildFilenamePreview('', 'png')).toEqual({
      prefix: '',
      rest: 'Example-Domain_20261120_143045.png',
      filename: 'Example-Domain_20261120_143045.png',
    });
    expect(buildFilenamePreview('', 'jpeg').filename.endsWith('.jpg')).toBe(true);
    expect(buildFilenamePreview('', 'webp').filename.endsWith('.webp')).toBe(true);
  });

  it('shows the sanitized prefix separately', () => {
    const preview = buildFilenamePreview('  my client! ', 'png');
    expect(preview.prefix).toBe('my-client_');
    expect(preview.rest).toBe('Example-Domain_20261120_143045.png');
    expect(preview.filename).toBe('my-client_Example-Domain_20261120_143045.png');
  });

  it('ignores a prefix that sanitizes to nothing', () => {
    expect(buildFilenamePreview('!!!', 'png').prefix).toBe('');
  });
});

describe('section scroll spy', () => {
  const sections = [
    { id: 'output', top: 16 },
    { id: 'capture', top: 300 },
    { id: 'general', top: 700 },
    { id: 'about', top: 900 },
  ];

  it('starts on the first section', () => {
    expect(pickActiveSection(sections, 0, 400, 1100)).toBe('output');
  });

  it('highlights the last section whose top has reached the view', () => {
    expect(pickActiveSection(sections, 270, 400, 1100)).toBe('capture');
    expect(pickActiveSection(sections, 440, 400, 1100)).toBe('capture');
  });

  it('makes the last tab active at the bottom even when it never reaches the top', () => {
    expect(pickActiveSection(sections, 700, 400, 1100)).toBe('about');
  });

  it('still passes through General on a wheel scroll even though the body stops early', () => {
    // General's top reaches the view only 2px before the end, so without the spread-out switch
    // points the highlight would jump from Capture straight to About.
    const seen = [0, 280, 480, 600, 700].map((scrollTop) =>
      pickActiveSection(sections, scrollTop, 400, 1100)
    );
    expect(seen).toEqual(['output', 'capture', 'general', 'about', 'about']);
  });

  it('follows the order Output, Capture, General, About over a full scroll', () => {
    const order: string[] = [];
    for (let scrollTop = 0; scrollTop <= 700; scrollTop += 10) {
      const id = pickActiveSection(sections, scrollTop, 400, 1100) as string;
      if (order.at(-1) !== id) order.push(id);
    }
    expect(order).toEqual(['output', 'capture', 'general', 'about']);
  });

  it('uses the plain rule when every section can reach the top', () => {
    expect(pickActiveSection(sections, 700, 400, 2000)).toBe('general');
    expect(pickActiveSection(sections, 880, 400, 2000)).toBe('about');
  });

  it('returns null with no sections', () => {
    expect(pickActiveSection([], 0, 400, 400)).toBeNull();
  });
});

describe('summarizeShortcuts', () => {
  const shortcuts = [
    { name: 'region-screenshot', label: 'Region', keys: ['Alt', 'A'] },
    { name: 'viewport-screenshot', label: 'Viewport', keys: ['Alt', 'V'] },
    { name: 'element-screenshot', label: 'Element', keys: ['Alt', 'I'] },
    { name: 'fullpage-screenshot', label: 'Full Page', keys: [] },
  ];

  it('shows the viewport binding, counts the other assigned ones and the unset ones', () => {
    expect(summarizeShortcuts(shortcuts)).toBe('Alt+V viewport · 2 more · 1 not set');
    expect(summarizeShortcuts(shortcuts.slice(0, 3))).toBe('Alt+V viewport · 2 more');
  });

  it('handles macOS glyph keys, loading and no bindings', () => {
    expect(
      summarizeShortcuts([{ name: 'region-screenshot', label: 'Region', keys: ['⌃', '⌘', 'A'] }])
    ).toBe('⌃⌘A region');
    expect(summarizeShortcuts(null)).toBe('Loading shortcuts');
    expect(summarizeShortcuts([{ name: 'a', label: 'Region', keys: [] }])).toBe(
      'No shortcuts assigned'
    );
  });
});
