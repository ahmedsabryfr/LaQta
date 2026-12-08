// Pure rules for the autosaved editor session: what is saved, when, and which saved sessions
// are kept. The IndexedDB I/O lives in sessionStore.ts.
import type { AnnotationShape, ImagePayload } from '@/types/annotation';
import { getCaptureDensity } from './resolutionScale';

export const SESSION_SCHEMA_VERSION = 1;

/** Image metadata kept with a session; the image itself is stored as a Blob beside it. */
export type StoredSessionPayload = Omit<
  ImagePayload,
  'base64' | 'composition' | 'width' | 'height'
>;

export interface StoredSession {
  id: string;
  schemaVersion: typeof SESSION_SCHEMA_VERSION;
  createdAt: number;
  updatedAt: number;
  /** A label for a future recent-sessions list: page title or file name. */
  title: string;
  /** The working image every saved history entry draws on (cropped, when a crop is active). */
  image: Blob;
  imageWidth: number;
  imageHeight: number;
  payload: StoredSessionPayload;
  history: AnnotationShape[][];
  historyIndex: number;
  /** True when the latest state was never downloaded or copied. */
  hasUnexportedChanges: boolean;
}

/** Light view of a stored session, enough to choose which ones to keep. */
export interface StoredSessionMeta {
  id: string;
  updatedAt: number;
  /** Approximate bytes the session takes on disk; unknown counts as 0. */
  byteSize?: number;
}

/**
 * What the Recent edits grid shows for a session, kept in its own store so the grid never reads
 * the full image or history. The thumbnail is filled in later, off the save path.
 */
export interface StoredSessionSummary extends StoredSessionMeta {
  createdAt: number;
  title: string;
  /** Where the image came from: the page's domain, when it was a capture. */
  domain?: string;
  imageWidth: number;
  imageHeight: number;
  /** Annotations in the saved state. */
  shapeCount: number;
  /** Set for a combined board: how many images went into it. */
  boardItemCount?: number;
  byteSize: number;
  /** Identifies the image the thumbnail was made from; a crop changes it. */
  imageKey: string;
  thumbnail?: Blob;
  /** The `imageKey` the thumbnail belongs to. */
  thumbnailKey?: string;
}

export interface SessionRetention {
  /** Most sessions kept, newest first. */
  maxCount: number;
  /** Sessions not updated for longer than this are dropped. */
  maxAgeMs?: number;
  /** Total bytes kept, newest first; a session that would go over is dropped. */
  maxTotalBytes?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MB = 1024 * 1024;

/**
 * Recent edits: the last 10, none older than a week, 200 MB at most. A viewport capture is
 * 1–4 MB and a long full-page capture 5–25 MB, so ten typical edits fit with room to spare;
 * the cap only bites on huge boards and very tall pages (a 40 MP PNG can pass 50 MB), where
 * keeping ten would hold half a gigabyte of disk for a convenience list. The open session is
 * always kept, even when it alone is over the cap.
 */
export const SESSION_RETENTION: SessionRetention = {
  maxCount: 10,
  maxAgeMs: 7 * DAY_MS,
  maxTotalBytes: 200 * MB,
};

export const AUTOSAVE_DELAY_MS = 800;

export const createSessionId = () =>
  `session_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

/**
 * Ids of the sessions the retention policy drops. `keepIds` are never dropped, but they count
 * toward the limits. Newest first, a session is kept while it is young enough, the count is not
 * reached and it fits in what is left of the byte budget, so one huge edit does not push out
 * the small ones after it.
 */
export const selectSessionsToPrune = (
  sessions: readonly StoredSessionMeta[],
  retention: SessionRetention,
  now: number,
  keepIds: readonly string[] = []
): string[] => {
  const keep = new Set(keepIds);
  const newestFirst = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  const dropped: string[] = [];
  let kept = 0;
  let keptBytes = 0;

  for (const session of newestFirst) {
    if (!keep.has(session.id)) continue;
    kept += 1;
    keptBytes += session.byteSize ?? 0;
  }

  for (const session of newestFirst) {
    if (keep.has(session.id)) continue;
    const bytes = session.byteSize ?? 0;
    const tooOld = retention.maxAgeMs !== undefined && now - session.updatedAt > retention.maxAgeMs;
    const tooMany = kept >= retention.maxCount;
    const tooBig =
      retention.maxTotalBytes !== undefined && keptBytes + bytes > retention.maxTotalBytes;
    if (tooOld || tooMany || tooBig) {
      dropped.push(session.id);
    } else {
      kept += 1;
      keptBytes += bytes;
    }
  }

  return dropped;
};

/** Rough bytes a history takes once stored: a fixed cost per shape plus its points and text. */
export const estimateHistoryBytes = (history: readonly (readonly AnnotationShape[])[]) => {
  let bytes = 0;
  for (const entry of history) {
    bytes += 16;
    for (const shape of entry) {
      bytes += 240;
      const points = (shape as { points?: unknown }).points;
      if (Array.isArray(points)) bytes += points.length * 9;
      const text = (shape as { text?: unknown }).text;
      if (typeof text === 'string') bytes += text.length * 2;
    }
  }
  return bytes;
};

/** Ties a thumbnail to the image it was made from; a crop or a new image changes it. */
export const getSessionImageKey = (image: Blob, width: number, height: number) =>
  `${width}x${height}:${image.size}`;

/** The grid's view of a session record. The thumbnail is added separately. */
export const buildSessionSummary = (
  record: StoredSession,
  extra: { domain?: string; boardItemCount?: number } = {}
): StoredSessionSummary => {
  const shapes = record.history[record.historyIndex] ?? [];
  return {
    id: record.id,
    updatedAt: record.updatedAt,
    createdAt: record.createdAt,
    title: record.title,
    domain: extra.domain ?? record.payload.domain,
    imageWidth: record.imageWidth,
    imageHeight: record.imageHeight,
    shapeCount: shapes.length,
    boardItemCount: extra.boardItemCount,
    byteSize: record.image.size + estimateHistoryBytes(record.history),
    imageKey: getSessionImageKey(record.image, record.imageWidth, record.imageHeight),
  };
};

/**
 * The part of the undo history that draws on the current working image: from the image
 * keyframe active at `historyIndex` up to (not including) the next keyframe. Entries before a
 * crop belong to a different image, so they are left out.
 */
export const getSessionHistorySegment = (
  historyLength: number,
  historyIndex: number,
  keyframeIndexes: readonly number[]
): { start: number; end: number } => {
  const sorted = [...keyframeIndexes].sort((a, b) => a - b);
  let start = 0;
  let end = historyLength;
  for (const index of sorted) {
    if (index <= historyIndex) {
      start = Math.max(start, index);
    } else {
      end = Math.min(end, index);
      break;
    }
  }
  return { start, end: Math.max(end, start + 1) };
};

/**
 * Whether the editor state is worth saving: a freshly opened image (so a new capture replaces
 * the last session at once), or any edit since. A pristine state after "Reset all" is not.
 */
export const shouldAutosave = ({
  hasImage,
  isNewSessionUnsaved,
  historyLength,
  historyIndex,
  shapeCount,
}: {
  hasImage: boolean;
  isNewSessionUnsaved: boolean;
  historyLength: number;
  historyIndex: number;
  shapeCount: number;
}) => {
  if (!hasImage) return false;
  if (isNewSessionUnsaved) return true;
  return historyLength > 1 || historyIndex > 0 || shapeCount > 0;
};

/**
 * Payload metadata to store. The bitmap size is dropped (the restored image supplies its own),
 * and so are multi-image layout details (the source images are not kept). The capture density
 * and the original width are kept so annotations size the same after a restore.
 */
export const toStoredSessionPayload = (
  payload: ImagePayload | null,
  sourceWidth: number
): StoredSessionPayload => {
  const rest: Partial<ImagePayload> = { ...(payload ?? {}) };
  delete rest.base64;
  delete rest.composition;
  delete rest.width;
  delete rest.height;
  return {
    ...rest,
    mime: rest.mime || 'image/png',
    pixelDensity: getCaptureDensity(payload),
    sourceWidth: payload?.sourceWidth ?? (sourceWidth > 0 ? sourceWidth : undefined),
  };
};

export const getSessionTitle = (payload: StoredSessionPayload) =>
  payload.pageTitle || payload.filename || payload.domain || 'Untitled image';

/** Guards a record read back from storage before it is restored. */
export const isRestorableSession = (value: unknown): value is StoredSession => {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<StoredSession>;
  return (
    session.schemaVersion === SESSION_SCHEMA_VERSION &&
    typeof session.id === 'string' &&
    typeof session.updatedAt === 'number' &&
    typeof Blob !== 'undefined' &&
    session.image instanceof Blob &&
    session.image.size > 0 &&
    Array.isArray(session.history) &&
    session.history.length > 0 &&
    session.history.every(Array.isArray) &&
    typeof session.historyIndex === 'number' &&
    Number.isInteger(session.historyIndex) &&
    session.historyIndex >= 0 &&
    session.historyIndex < session.history.length &&
    Boolean(session.payload) &&
    typeof session.payload === 'object'
  );
};
