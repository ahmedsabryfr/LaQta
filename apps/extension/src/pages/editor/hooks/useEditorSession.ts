// Autosaves the open image and its undo history to IndexedDB (debounced), saves on demand before
// the image is set aside, and warns before leaving with changes never downloaded or copied.
import { useCallback, useEffect, useRef } from 'react';
import type { AnnotationShape, ImagePayload } from '@/types/annotation';
import type { EditorSessionInfo } from '../types';
import type { ImageKeyframe } from '../utils/imageKeyframes';
import {
  AUTOSAVE_DELAY_MS,
  SESSION_RETENTION,
  SESSION_SCHEMA_VERSION,
  getSessionHistorySegment,
  getSessionTitle,
  shouldAutosave,
  toStoredSessionPayload,
  type StoredSession,
} from '../utils/editorSession';
import { pruneSessions, putSession, setSessionThumbnail } from '../utils/sessionStore';
import { getClaimedSessionIds } from '../utils/sessionLocks';
import { renderThumbnail, whenIdle } from '../utils/sessionThumbnail';

interface UseEditorSessionParams {
  session: EditorSessionInfo | null;
  payload: ImagePayload | null;
  hasImage: boolean;
  sourceWidth: number;
  history: AnnotationShape[][];
  historyIndex: number;
  getKeyframes: () => readonly ImageKeyframe[];
}

export interface UseEditorSessionReturn {
  /** Records that the current state was downloaded or copied. */
  markExported: () => void;
  /** Saves the current state now; resolves with the saved session id, if there is one. */
  flush: () => Promise<string | null>;
}

const getActiveKeyframe = (keyframes: readonly ImageKeyframe[], historyIndex: number) => {
  let active: ImageKeyframe | undefined;
  for (const keyframe of keyframes) {
    if (keyframe.historyIndex <= historyIndex) active = keyframe;
    else break;
  }
  return active;
};

const useEditorSession = ({
  session,
  payload,
  hasImage,
  sourceWidth,
  history,
  historyIndex,
  getKeyframes,
}: UseEditorSessionParams): UseEditorSessionReturn => {
  // Latest inputs, read by the debounced save and the unload handler.
  const latestRef = useRef({ session, payload, hasImage, sourceWidth, history, historyIndex });
  latestRef.current = { session, payload, hasImage, sourceWidth, history, historyIndex };

  /** History entry that was last exported (or the pristine one); null means never exported. */
  const exportedEntryRef = useRef<AnnotationShape[] | null>(null);
  /** A new session is saved once even without edits, so a new capture replaces the old one. */
  const unsavedNewSessionIdRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  /** Saves and deletes run one at a time, in order, so a late save never undoes a delete. */
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const blobCacheRef = useRef<{ url: string; blob: Blob } | null>(null);
  /** `${sessionId}:${imageKey}` of the last thumbnail asked for, so each image makes one. */
  const thumbnailRequestRef = useRef<string | null>(null);
  const cancelThumbnailRef = useRef<(() => void) | null>(null);

  /**
   * Makes the Recent edits thumbnail when the page is idle, after the save: decoding and scaling
   * run in createImageBitmap and encoding in OffscreenCanvas, so drawing never waits on it.
   */
  const scheduleThumbnail = useCallback(
    (id: string, imageKey: string, image: Blob, width: number, height: number) => {
      const request = `${id}:${imageKey}`;
      if (thumbnailRequestRef.current === request) return;
      thumbnailRequestRef.current = request;
      cancelThumbnailRef.current?.();
      cancelThumbnailRef.current = whenIdle(() => {
        cancelThumbnailRef.current = null;
        void renderThumbnail(image, width, height)
          .then((thumbnail) => thumbnail && setSessionThumbnail(id, imageKey, thumbnail))
          .catch((error) => {
            console.warn('Could not make the recent-edit thumbnail:', error);
            if (thumbnailRequestRef.current === request) thumbnailRequestRef.current = null;
          });
      });
    },
    []
  );

  const enqueue = useCallback((task: () => Promise<void>) => {
    queueRef.current = queueRef.current.then(task).catch((error) => {
      console.warn('Editor session autosave failed:', error);
    });
    return queueRef.current;
  }, []);

  const hasUnexportedChanges = useCallback(() => {
    const { session: current, history: entries, historyIndex: index } = latestRef.current;
    if (!current) return false;
    return entries[index] !== exportedEntryRef.current;
  }, []);

  // A new session starts clean; a restored one keeps the flag it was saved with.
  const sessionId = session?.id ?? null;
  useEffect(() => {
    const current = latestRef.current;
    if (!current.session) {
      exportedEntryRef.current = null;
      unsavedNewSessionIdRef.current = null;
      return;
    }
    exportedEntryRef.current = current.session.hasUnexportedChanges
      ? null
      : (current.history[current.historyIndex] ?? null);
    unsavedNewSessionIdRef.current = current.session.restored ? null : current.session.id;
  }, [sessionId]);

  const readImageBlob = useCallback(async (url: string) => {
    if (blobCacheRef.current?.url === url) return blobCacheRef.current.blob;
    const response = await fetch(url);
    const blob = await response.blob();
    blobCacheRef.current = { url, blob };
    return blob;
  }, []);

  const saveNow = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const current = latestRef.current;
    const activeSession = current.session;
    if (!activeSession) return Promise.resolve();
    const shapes = current.history[current.historyIndex] ?? [];
    const isNewSessionUnsaved = unsavedNewSessionIdRef.current === activeSession.id;
    if (
      !shouldAutosave({
        hasImage: current.hasImage,
        isNewSessionUnsaved,
        historyLength: current.history.length,
        historyIndex: current.historyIndex,
        shapeCount: shapes.length,
      })
    ) {
      return Promise.resolve();
    }

    const keyframes = getKeyframes();
    const keyframe = getActiveKeyframe(keyframes, current.historyIndex);
    const imageUrl = keyframe?.snapshot.objectUrl;
    if (!keyframe || !imageUrl) return Promise.resolve();

    const { start, end } = getSessionHistorySegment(
      current.history.length,
      current.historyIndex,
      keyframes.map((item) => item.historyIndex)
    );
    const storedPayload = toStoredSessionPayload(current.payload, current.sourceWidth);
    // The stored payload drops the board layout; the grid still says it was a board.
    const summaryExtra = { boardItemCount: current.payload?.composition?.itemCount };
    const unexported = hasUnexportedChanges();

    return enqueue(async () => {
      // The image was closed or replaced while waiting: nothing to save for it any more.
      if (latestRef.current.session?.id !== activeSession.id) return;
      const image = await readImageBlob(imageUrl);
      if (latestRef.current.session?.id !== activeSession.id) return;
      const record: StoredSession = {
        id: activeSession.id,
        schemaVersion: SESSION_SCHEMA_VERSION,
        createdAt: activeSession.createdAt,
        updatedAt: Date.now(),
        title: getSessionTitle(storedPayload),
        image,
        imageWidth: keyframe.snapshot.imageSize.width,
        imageHeight: keyframe.snapshot.imageSize.height,
        payload: storedPayload,
        history: current.history.slice(start, end),
        historyIndex: current.historyIndex - start,
        hasUnexportedChanges: unexported,
      };
      const summary = await putSession(record, summaryExtra);
      if (unsavedNewSessionIdRef.current === activeSession.id) {
        unsavedNewSessionIdRef.current = null;
      }
      if (summary.thumbnailKey !== summary.imageKey) {
        scheduleThumbnail(
          record.id,
          summary.imageKey,
          image,
          record.imageWidth,
          record.imageHeight
        );
      }
      // Sessions open in other tabs are kept too, so this tab never deletes their work.
      const claimed = await getClaimedSessionIds().catch(() => []);
      await pruneSessions(SESSION_RETENTION, [activeSession.id, ...claimed]);
    });
  }, [enqueue, getKeyframes, hasUnexportedChanges, readImageBlob, scheduleThumbnail]);

  // Debounced save after every change of image or history.
  useEffect(() => {
    if (!sessionId) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void saveNow();
    }, AUTOSAVE_DELAY_MS);
  }, [sessionId, history, historyIndex, saveNow]);

  // Leaving the page or hiding the tab saves at once instead of waiting for the debounce.
  useEffect(() => {
    const flush = () => {
      if (timerRef.current !== null) void saveNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [saveNow]);

  // Ask before leaving only when there is work that was never downloaded or copied.
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnexportedChanges()) return;
      event.preventDefault();
      // Older Chrome versions need returnValue set to show the prompt.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnexportedChanges]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      cancelThumbnailRef.current?.();
    },
    []
  );

  const markExported = useCallback(() => {
    const { history: entries, historyIndex: index } = latestRef.current;
    exportedEntryRef.current = entries[index] ?? null;
    // Store the clean flag too, so a restored session does not warn for work already exported.
    void saveNow();
  }, [saveNow]);

  const flush = useCallback(async () => {
    const id = latestRef.current.session?.id ?? null;
    await saveNow();
    await queueRef.current;
    return id;
  }, [saveNow]);

  return { markExported, flush };
};

export default useEditorSession;
