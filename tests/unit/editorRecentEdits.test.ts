import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredSessionSummary } from '@/pages/editor/utils/editorSession';
import {
  createDeferredRemoval,
  formatBytes,
  formatClearAllMessage,
  formatRecentDetail,
  formatRecentSource,
  formatRelativeTime,
} from '@/pages/editor/utils/recentEdits';
import {
  THUMBNAIL_HEIGHT,
  THUMBNAIL_WIDTH,
  getThumbnailGeometry,
} from '@/pages/editor/utils/sessionThumbnail';

describe('createDeferredRemoval (Clear all and delete, with Undo)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const commit = vi.fn<(ids: string[]) => void>();
    const onChange = vi.fn<(ids: ReadonlySet<string>) => void>();
    const removal = createDeferredRemoval({ delayMs: 8000, commit, onChange });
    return { commit, onChange, removal };
  };

  it('hides at once and deletes only after the Undo window', () => {
    const { commit, removal } = setup();
    removal.schedule(['a', 'b', 'c']);
    expect([...removal.hiddenIds()]).toEqual(['a', 'b', 'c']);
    expect(commit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(7999);
    expect(commit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledWith(['a', 'b', 'c']);
  });

  it('Undo brings everything back and deletes nothing', () => {
    const { commit, onChange, removal } = setup();
    removal.schedule(['a', 'b']);
    expect(removal.undo()).toBe(true);
    expect(removal.hiddenIds().size).toBe(0);
    expect(onChange).toHaveBeenLastCalledWith(new Set());
    vi.advanceTimersByTime(20_000);
    expect(commit).not.toHaveBeenCalled();
    // Nothing left to undo.
    expect(removal.undo()).toBe(false);
  });

  it('a second removal commits the first, so Undo only restores the latest', () => {
    const { commit, removal } = setup();
    removal.schedule(['a']);
    removal.schedule(['b', 'c']);
    expect(commit).toHaveBeenCalledWith(['a']);
    removal.undo();
    expect([...removal.hiddenIds()]).toEqual(['a']);
    vi.advanceTimersByTime(20_000);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('flush (leaving the page) deletes at once, only once', () => {
    const { commit, removal } = setup();
    removal.schedule(['a']);
    removal.flush();
    removal.flush();
    vi.advanceTimersByTime(20_000);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('ignores an empty removal', () => {
    const { commit, onChange, removal } = setup();
    removal.schedule([]);
    expect(onChange).not.toHaveBeenCalled();
    removal.flush();
    expect(commit).not.toHaveBeenCalled();
  });
});

describe('recent edit labels', () => {
  const MINUTE = 60 * 1000;
  const base: StoredSessionSummary = {
    id: 's',
    updatedAt: 0,
    createdAt: 0,
    title: 'Docs',
    domain: 'github.com',
    imageWidth: 2880,
    imageHeight: 1800,
    shapeCount: 5,
    byteSize: 1,
    imageKey: 'k',
  };

  it('formats relative time', () => {
    expect(formatRelativeTime(0, 30 * 1000)).toBe('just now');
    expect(formatRelativeTime(0, 2 * MINUTE)).toBe('2 min ago');
    expect(formatRelativeTime(0, 3 * 60 * MINUTE)).toBe('3 h ago');
    expect(formatRelativeTime(0, 30 * 60 * MINUTE)).toBe('yesterday');
    expect(formatRelativeTime(0, 4 * 24 * 60 * MINUTE)).toBe('4 days ago');
    expect(formatRelativeTime(10, 0)).toBe('just now');
  });

  it('describes source, size and annotations', () => {
    expect(formatRecentSource(base)).toBe('github.com · 2880 × 1800');
    expect(formatRecentSource({ ...base, boardItemCount: 3 })).toBe(
      'Board · 3 images · 2880 × 1800'
    );
    expect(formatRecentSource({ ...base, domain: undefined })).toBe('2880 × 1800');
    expect(formatRecentDetail(base, 2 * MINUTE)).toBe('5 annotations · 2 min ago');
    expect(formatRecentDetail({ ...base, shapeCount: 1 }, 0)).toBe('1 annotation · just now');
    expect(formatRecentDetail({ ...base, shapeCount: 0 }, 0)).toBe('No annotations · just now');
  });

  it('says when Clear all kept edits open in other tabs', () => {
    expect(formatClearAllMessage(1, 0)).toBe('Cleared 1 recent edit.');
    expect(formatClearAllMessage(7, 0)).toBe('Cleared 7 recent edits.');
    expect(formatClearAllMessage(7, 2)).toBe('Cleared 7 recent edits. Kept 2 open in other tabs.');
    expect(formatClearAllMessage(3, 1)).toBe('Cleared 3 recent edits. Kept 1 open in another tab.');
  });

  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('1 KB');
    expect(formatBytes(840 * 1024)).toBe('840 KB');
    expect(formatBytes(1.25 * 1024 * 1024)).toBe('1.3 MB');
    expect(formatBytes(34.4 * 1024 * 1024)).toBe('34 MB');
  });
});

describe('getThumbnailGeometry', () => {
  it('scales a screen-shaped capture down to fill the box', () => {
    const geometry = getThumbnailGeometry(2880, 1800);
    expect(geometry).toMatchObject({ width: THUMBNAIL_WIDTH, height: THUMBNAIL_HEIGHT, sy: 0 });
    // 2880 × 1800 is 1.6:1, exactly the box shape: the whole image is used.
    expect(geometry).toMatchObject({ sx: 0, sw: 2880, sh: 1800 });
  });

  it('keeps the top of a tall full-page capture instead of shrinking it to a sliver', () => {
    const geometry = getThumbnailGeometry(1440, 20_000)!;
    expect(geometry.width).toBe(THUMBNAIL_WIDTH);
    expect(geometry.height).toBe(THUMBNAIL_HEIGHT);
    expect(geometry.sy).toBe(0);
    expect(geometry.sw).toBe(1440);
    expect(geometry.sh).toBe(900);
  });

  it('keeps the middle of a wide image', () => {
    const geometry = getThumbnailGeometry(6000, 600)!;
    expect(geometry.height).toBe(THUMBNAIL_HEIGHT);
    expect(geometry.width).toBe(THUMBNAIL_WIDTH);
    expect(geometry.sh).toBe(600);
    expect(geometry.sw).toBe(960);
    expect(geometry.sx).toBe((6000 - 960) / 2);
  });

  it('never scales a small image up', () => {
    expect(getThumbnailGeometry(200, 100)).toEqual({
      sx: 0,
      sy: 0,
      sw: 200,
      sh: 100,
      width: 200,
      height: 100,
    });
  });

  it('crops a small tall image without scaling it', () => {
    expect(getThumbnailGeometry(300, 1000)).toMatchObject({
      sw: 300,
      sh: 300,
      width: 300,
      height: 300,
    });
  });

  it('rejects an empty image', () => {
    expect(getThumbnailGeometry(0, 100)).toBeNull();
  });
});
