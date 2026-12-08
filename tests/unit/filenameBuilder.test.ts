import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildFilename,
  getFormatMeta,
  normalizeFormat,
  sanitizeFilenamePart,
} from '@/shared/filenameBuilder';
import { getExtFromMime, withMimeExtension } from '@/background/capture/imageData';

describe('sanitizeFilenamePart', () => {
  it('collapses whitespace into single dashes', () => {
    expect(sanitizeFilenamePart('  hello   big world ')).toBe('hello-big-world');
  });

  it('removes characters that are unsafe in filenames', () => {
    expect(sanitizeFilenamePart('a<b>c:"d"|e?f*g')).toBe('abcdefg');
  });

  it('never keeps path separators or leading dots (no path traversal)', () => {
    const cleaned = sanitizeFilenamePart('../../etc/passwd');
    expect(cleaned).toBe('etcpasswd');
    expect(cleaned).not.toMatch(/[/\\]/);
    expect(sanitizeFilenamePart('..\\..\\windows\\system32')).toBe('windowssystem32');
    expect(sanitizeFilenamePart('..')).toBe('');
  });

  it('strips non-ASCII characters and edge punctuation', () => {
    expect(sanitizeFilenamePart('--__café.__')).toBe('caf');
  });
});

describe('format helpers', () => {
  it('normalizes format aliases', () => {
    expect(normalizeFormat('JPG')).toBe('jpeg');
    expect(normalizeFormat('jpeg')).toBe('jpeg');
    expect(normalizeFormat('webp')).toBe('webp');
    expect(normalizeFormat('png')).toBe('png');
    expect(normalizeFormat('gif')).toBe('png');
    expect(normalizeFormat(undefined)).toBe('jpeg');
  });

  it('returns mime and extension for each format', () => {
    expect(getFormatMeta('jpeg')).toEqual({ fmt: 'jpeg', mime: 'image/jpeg', ext: 'jpg' });
    expect(getFormatMeta('webp')).toEqual({ fmt: 'webp', mime: 'image/webp', ext: 'webp' });
    expect(getFormatMeta('png')).toEqual({ fmt: 'png', mime: 'image/png', ext: 'png' });
  });

  it('swaps the extension to match the real mime type', () => {
    expect(getExtFromMime('image/jpeg')).toBe('jpg');
    expect(getExtFromMime('image/webp')).toBe('webp');
    expect(getExtFromMime('image/png')).toBe('png');
    expect(withMimeExtension('shot_2025.png', 'image/webp')).toBe('shot_2025.webp');
    expect(withMimeExtension('shot', 'image/jpeg')).toBe('shot.jpg');
    expect(withMimeExtension('a.b.c.png', 'image/jpeg')).toBe('a.b.c.jpg');
  });
});

describe('buildFilename', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 10, 28, 14, 30, 45));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('builds a viewport filename with timestamp and extension', () => {
    expect(buildFilename({ kind: 'viewport', title: 'My Page', imageFormat: 'png' })).toEqual({
      filename: 'My-Page_20251128_143045.png',
      mime: 'image/png',
    });
  });

  it('prepends the sanitized prefix', () => {
    const { filename } = buildFilename({
      kind: 'viewport',
      title: 'Home',
      prefix: 'my prefix/x',
      imageFormat: 'jpeg',
    });
    expect(filename).toBe('my-prefixx_Home_20251128_143045.jpg');
  });

  it('adds dimensions for breakpoint and region captures', () => {
    expect(
      buildFilename({
        kind: 'breakpoint',
        title: 'Home',
        imageFormat: 'png',
        breakpoint: { width: 1440, height: 900 },
      }).filename
    ).toBe('Home_20251128_143045_1440x900.png');
    expect(
      buildFilename({ kind: 'region', host: 'example.com', width: 300, height: 200 }).filename
    ).toBe('example.com_20251128_143045_300x200.jpg');
  });

  it('adds scale and sequence suffixes', () => {
    expect(
      buildFilename({ kind: 'fullpage-standard', title: 'Doc', imageFormat: 'png', scale: 2 })
        .filename
    ).toBe('Doc_20251128_143045_2x.png');
    expect(
      buildFilename({
        kind: 'whatever-sequence',
        title: 'Doc',
        imageFormat: 'webp',
        segment: 3,
        totalSegments: 12,
      }).filename
    ).toBe('Doc_20251128_143045_part03-of-12.webp');
  });

  it('keeps at most six words and caps the title length', () => {
    const sixWords = buildFilename({
      kind: 'viewport',
      title: 'one two three four five six seven',
    });
    expect(sixWords.filename.startsWith('one-two-three-four-five-six_')).toBe(true);

    const long = buildFilename({ kind: 'viewport', title: 'a'.repeat(300) });
    const title = long.filename.split('_')[0];
    expect(title).toHaveLength(80);
  });

  it('falls back to "page" when the title sanitizes to nothing', () => {
    expect(buildFilename({ kind: 'viewport', title: '../..' }).filename).toBe(
      'page_20251128_143045.jpg'
    );
    expect(buildFilename({ kind: 'viewport' }).filename).toBe('page_20251128_143045.jpg');
  });

  it('never emits path separators even for hostile titles and prefixes', () => {
    const { filename } = buildFilename({
      kind: 'section',
      title: '../../../etc/passwd',
      prefix: '..\\..\\boot',
      host: '/root/.ssh',
    });
    expect(filename).not.toMatch(/[/\\]/);
    expect(filename.startsWith('.')).toBe(false);
    expect(filename).toBe('boot_etcpasswd_section_20251128_143045.jpg');
  });

  it('uses a default pattern for unknown kinds', () => {
    const { filename } = buildFilename({
      kind: 'unknown-kind' as never,
      title: 'X',
      imageFormat: 'png',
    });
    expect(filename).toBe('X_20251128_143045.png');
  });
});
