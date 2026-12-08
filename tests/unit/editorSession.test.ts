import { describe, expect, it } from 'vitest';
import type { AnnotationShape, ImagePayload } from '@/types/annotation';
import {
  SESSION_RETENTION,
  SESSION_SCHEMA_VERSION,
  buildSessionSummary,
  estimateHistoryBytes,
  getSessionImageKey,
  getSessionHistorySegment,
  getSessionTitle,
  isRestorableSession,
  selectSessionsToPrune,
  shouldAutosave,
  toStoredSessionPayload,
} from '@/pages/editor/utils/editorSession';

const DAY = 24 * 60 * 60 * 1000;
const MB = 1024 * 1024;

describe('selectSessionsToPrune', () => {
  const sessions = [
    { id: 'old', updatedAt: 1_000 },
    { id: 'newest', updatedAt: 9_000 },
    { id: 'middle', updatedAt: 5_000 },
  ];

  it('keeps the last 10 edits for a week, within 200 MB', () => {
    expect(SESSION_RETENTION).toEqual({
      maxCount: 10,
      maxAgeMs: 7 * DAY,
      maxTotalBytes: 200 * MB,
    });
  });

  it('drops the oldest past the count', () => {
    const now = 1_000_000;
    const twelve = Array.from({ length: 12 }, (_, index) => ({
      id: `s${index}`,
      updatedAt: now - index * 1000,
    }));
    expect(selectSessionsToPrune(twelve, SESSION_RETENTION, now)).toEqual(['s10', 's11']);
  });

  it('never drops a kept session, which still counts toward the limit', () => {
    expect(selectSessionsToPrune(sessions, { maxCount: 1 }, 10_000, ['old']).sort()).toEqual([
      'middle',
      'newest',
    ]);
    expect(selectSessionsToPrune(sessions, { maxCount: 2 }, 10_000, ['old'])).toEqual(['middle']);
  });

  it('drops sessions older than the age limit, even under the count', () => {
    const now = 30 * DAY;
    const many = Array.from({ length: 14 }, (_, day) => ({
      id: `day-${day}`,
      updatedAt: now - day * DAY,
    }));
    const dropped = selectSessionsToPrune(many, { maxCount: 10, maxAgeMs: 7 * DAY }, now);
    // Days 0..7 are within a week (8 sessions, under the cap of 10); 8..13 are too old.
    expect(dropped).toEqual(['day-8', 'day-9', 'day-10', 'day-11', 'day-12', 'day-13']);
  });

  it('keeps an old session that is open, whatever its age', () => {
    const now = 30 * DAY;
    expect(
      selectSessionsToPrune([{ id: 'open', updatedAt: 0 }], SESSION_RETENTION, now, ['open'])
    ).toEqual([]);
  });

  it('keeps the newest edits that fit the byte budget, skipping one that does not', () => {
    const retention = { maxCount: 10, maxTotalBytes: 100 };
    const sized = [
      { id: 'a', updatedAt: 5, byteSize: 40 },
      { id: 'huge', updatedAt: 4, byteSize: 90 },
      { id: 'b', updatedAt: 3, byteSize: 40 },
      { id: 'c', updatedAt: 2, byteSize: 30 },
    ];
    // a (40) + b (40) fit; huge would pass 100, and so would c after a and b.
    expect(selectSessionsToPrune(sized, retention, 10)).toEqual(['huge', 'c']);
  });

  it('counts the open session toward the byte budget even when it alone is over it', () => {
    const sized = [
      { id: 'open', updatedAt: 1, byteSize: 300 * MB },
      { id: 'small', updatedAt: 2, byteSize: 1 * MB },
    ];
    expect(selectSessionsToPrune(sized, SESSION_RETENTION, 3, ['open'])).toEqual(['small']);
  });

  it('drops nothing when within the policy', () => {
    expect(selectSessionsToPrune([{ id: 'a', updatedAt: 1 }], SESSION_RETENTION, 2)).toEqual([]);
    expect(selectSessionsToPrune([], SESSION_RETENTION, 2)).toEqual([]);
  });
});

describe('estimateHistoryBytes and buildSessionSummary', () => {
  const rect = { id: 'r', type: 'rect', x: 0, y: 0, width: 5, height: 5 } as AnnotationShape;
  const pen = { id: 'p', type: 'pen', points: [0, 0, 1, 1, 2, 2] } as unknown as AnnotationShape;

  it('grows with shapes and points', () => {
    expect(estimateHistoryBytes([[]])).toBeLessThan(estimateHistoryBytes([[rect]]));
    expect(estimateHistoryBytes([[rect]])).toBeLessThan(estimateHistoryBytes([[rect, pen]]));
  });

  it('summarises the saved state for the grid', () => {
    const image = new Blob([new Uint8Array(1000)], { type: 'image/png' });
    const summary = buildSessionSummary(
      {
        id: 's',
        schemaVersion: SESSION_SCHEMA_VERSION,
        createdAt: 1,
        updatedAt: 2,
        title: 'Docs',
        image,
        imageWidth: 300,
        imageHeight: 200,
        payload: { mime: 'image/png', domain: 'example.com' },
        history: [[], [rect], [rect, pen]],
        historyIndex: 1,
        hasUnexportedChanges: true,
      },
      { boardItemCount: 3 }
    );
    expect(summary).toMatchObject({
      id: 's',
      title: 'Docs',
      domain: 'example.com',
      imageWidth: 300,
      imageHeight: 200,
      shapeCount: 1,
      boardItemCount: 3,
      imageKey: getSessionImageKey(image, 300, 200),
    });
    expect(summary.byteSize).toBeGreaterThan(1000);
  });
});

describe('getSessionHistorySegment', () => {
  it('saves the whole history when there was no crop', () => {
    expect(getSessionHistorySegment(4, 3, [0])).toEqual({ start: 0, end: 4 });
    expect(getSessionHistorySegment(4, 1, [0])).toEqual({ start: 0, end: 4 });
  });

  it('starts at the crop that made the current image', () => {
    // 0 original, 2 crop: entries 2.. draw on the cropped image.
    expect(getSessionHistorySegment(5, 4, [0, 2])).toEqual({ start: 2, end: 5 });
  });

  it('stops before a later crop that only redo can reach', () => {
    expect(getSessionHistorySegment(6, 1, [0, 3])).toEqual({ start: 0, end: 3 });
  });

  it('always keeps the current entry', () => {
    expect(getSessionHistorySegment(1, 0, [])).toEqual({ start: 0, end: 1 });
  });
});

describe('shouldAutosave', () => {
  const base = {
    hasImage: true,
    isNewSessionUnsaved: false,
    historyLength: 1,
    historyIndex: 0,
    shapeCount: 0,
  };

  it('saves a newly opened image once, so a new capture replaces the last session', () => {
    expect(shouldAutosave({ ...base, isNewSessionUnsaved: true })).toBe(true);
  });

  it('saves any edit', () => {
    expect(shouldAutosave({ ...base, historyLength: 2, historyIndex: 1, shapeCount: 1 })).toBe(
      true
    );
    // Undone back to the start, with redo still available.
    expect(shouldAutosave({ ...base, historyLength: 3 })).toBe(true);
  });

  it('does not re-save the pristine state left by Reset all, or an empty editor', () => {
    expect(shouldAutosave(base)).toBe(false);
    expect(shouldAutosave({ ...base, hasImage: false, isNewSessionUnsaved: true })).toBe(false);
  });
});

describe('toStoredSessionPayload', () => {
  it('drops the image data, bitmap size and layout, keeping capture context', () => {
    const payload: ImagePayload = {
      base64: 'AAAA',
      mime: 'image/png',
      width: 2880,
      height: 1800,
      captureScale: 2,
      pixelDensity: 2,
      pageTitle: 'Docs',
      url: 'https://example.com',
    };
    const stored = toStoredSessionPayload(payload, 2880);
    expect(stored).toEqual({
      mime: 'image/png',
      captureScale: 2,
      pixelDensity: 2,
      pageTitle: 'Docs',
      url: 'https://example.com',
      sourceWidth: 2880,
    });
    expect(getSessionTitle(stored)).toBe('Docs');
  });

  it('keeps the first source width across repeated restores', () => {
    const restored: ImagePayload = { mime: 'image/png', sourceWidth: 1440, width: 900 };
    expect(toStoredSessionPayload(restored, 900).sourceWidth).toBe(1440);
  });

  it('does not carry a composition density that the editor ignores', () => {
    const composed = {
      mime: 'image/png',
      pixelDensity: 1,
      composition: { layout: 'grid' },
    } as unknown as ImagePayload;
    const stored = toStoredSessionPayload(composed, 3000);
    expect(stored.pixelDensity).toBeUndefined();
    expect('composition' in stored).toBe(false);
  });
});

describe('isRestorableSession', () => {
  const shapes: AnnotationShape[] = [];
  const valid = {
    id: 'session_1',
    schemaVersion: SESSION_SCHEMA_VERSION,
    createdAt: 1,
    updatedAt: 2,
    title: 'x',
    image: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
    imageWidth: 10,
    imageHeight: 10,
    payload: { mime: 'image/png' },
    history: [shapes],
    historyIndex: 0,
    hasUnexportedChanges: false,
  };

  it('accepts a well-formed record', () => {
    expect(isRestorableSession(valid)).toBe(true);
  });

  it('rejects records it cannot restore', () => {
    expect(isRestorableSession(null)).toBe(false);
    expect(isRestorableSession({ ...valid, schemaVersion: 99 })).toBe(false);
    expect(isRestorableSession({ ...valid, image: new Blob([]) })).toBe(false);
    expect(isRestorableSession({ ...valid, history: [] })).toBe(false);
    expect(isRestorableSession({ ...valid, historyIndex: 1 })).toBe(false);
    expect(isRestorableSession({ ...valid, history: [shapes, 'x'] })).toBe(false);
  });
});
