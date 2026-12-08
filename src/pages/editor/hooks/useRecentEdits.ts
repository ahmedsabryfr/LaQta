// Recent edits for the start screen: lists saved sessions (pruning first), fills in missing
// thumbnails when idle, and removes one or all of them with an Undo window instead of confirm().
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ShowToast } from '../types';
import { SESSION_RETENTION, type StoredSessionSummary } from '../utils/editorSession';
import {
  deleteSessions,
  listSessionSummaries,
  loadSession,
  pruneSessions,
  setSessionThumbnail,
} from '../utils/sessionStore';
import { getClaimedSessionIds, getHeldSessionId } from '../utils/sessionLocks';
import { createDeferredRemoval, formatClearAllMessage } from '../utils/recentEdits';
import { renderThumbnail, whenIdle } from '../utils/sessionThumbnail';
import { UNDO_TOAST_MS } from './useExportActions';

export interface RecentEdit {
  summary: StoredSessionSummary;
  thumbnailUrl: string | null;
  /** Open in another editor tab: it opens here as a copy, and Clear all leaves it. */
  isOpenElsewhere: boolean;
}

interface UseRecentEditsParams {
  /** Only list while the start screen shows. */
  enabled: boolean;
  showToast: ShowToast;
  dismissToast: () => void;
}

export interface UseRecentEditsReturn {
  items: RecentEdit[];
  isLoading: boolean;
  /** The time relative labels count from. */
  now: number;
  /** Bytes the listed edits take on disk. */
  totalBytes: number;
  remove: (id: string) => void;
  clearAll: () => void;
  refresh: () => Promise<void>;
}

const MINUTE_MS = 60 * 1000;

const useRecentEdits = ({
  enabled,
  showToast,
  dismissToast,
}: UseRecentEditsParams): UseRecentEditsReturn => {
  const [summaries, setSummaries] = useState<StoredSessionSummary[]>([]);
  const [claimedIds, setClaimedIds] = useState<ReadonlySet<string>>(new Set());
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  /** "Now" for the relative times, ticking each minute while the screen shows. */
  const [now, setNow] = useState(() => Date.now());
  const [failedThumbnailIds, setFailedThumbnailIds] = useState<ReadonlySet<string>>(new Set());
  const isMountedRef = useRef(true);
  const loadTokenRef = useRef(0);

  const refresh = useCallback(async () => {
    const token = ++loadTokenRef.current;
    try {
      const claimed = await getClaimedSessionIds();
      // Prune on open: what retention dropped since the last visit never shows.
      await pruneSessions(SESSION_RETENTION, claimed).catch(() => undefined);
      const next = await listSessionSummaries();
      if (!isMountedRef.current || token !== loadTokenRef.current) return;
      const own = getHeldSessionId();
      setClaimedIds(new Set(claimed.filter((id) => id !== own)));
      setSummaries(next);
      setNow(Date.now());
    } catch (error) {
      console.warn('Could not list recent edits:', error);
    } finally {
      if (isMountedRef.current && token === loadTokenRef.current) setIsLoading(false);
    }
  }, []);

  const [removal] = useState(() =>
    createDeferredRemoval({
      delayMs: UNDO_TOAST_MS,
      onChange: (ids) => {
        if (isMountedRef.current) setHiddenIds(ids);
      },
      commit: (ids) => {
        // Never delete what a tab has open now (Undo of Close image may have reopened one).
        void getClaimedSessionIds()
          .catch(() => [] as string[])
          .then((claimed) => deleteSessions(ids.filter((id) => !claimed.includes(id))))
          .catch((error) => console.warn('Could not remove recent edits:', error))
          .then(() => (isMountedRef.current ? refresh() : undefined));
      },
    })
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // List on showing; commit a pending removal on leaving the start screen or the page.
  useEffect(() => {
    if (!enabled) return;
    setIsLoading(true);
    void refresh();
    const clock = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    window.addEventListener('pagehide', removal.flush);
    return () => {
      window.clearInterval(clock);
      window.removeEventListener('pagehide', removal.flush);
      removal.flush();
    };
  }, [enabled, refresh, removal]);

  // Thumbnail URLs, made from the stored blobs and revoked when they change.
  const thumbnailUrls = useMemo(() => {
    const urls = new Map<string, string>();
    for (const summary of summaries) {
      if (summary.thumbnail && summary.thumbnailKey === summary.imageKey) {
        urls.set(summary.id, URL.createObjectURL(summary.thumbnail));
      }
    }
    return urls;
  }, [summaries]);
  useEffect(
    () => () => {
      for (const url of thumbnailUrls.values()) URL.revokeObjectURL(url);
    },
    [thumbnailUrls]
  );

  // Edits saved without a thumbnail (from before this version, or a tab closed before it was
  // idle) get one now, one at a time, when the page is idle.
  const missingThumbnailId = enabled
    ? summaries.find(
        (summary) =>
          summary.thumbnailKey !== summary.imageKey && !failedThumbnailIds.has(summary.id)
      )?.id
    : undefined;
  useEffect(() => {
    if (!missingThumbnailId) return;
    const id = missingThumbnailId;
    return whenIdle(() => {
      void (async () => {
        const session = await loadSession(id);
        if (!session) throw new Error('Session is gone');
        const thumbnail = await renderThumbnail(
          session.image,
          session.imageWidth,
          session.imageHeight
        );
        if (!thumbnail) throw new Error('Thumbnails are not supported here');
        const summary = summaries.find((item) => item.id === id);
        if (!summary || !(await setSessionThumbnail(id, summary.imageKey, thumbnail))) {
          throw new Error('Session changed');
        }
        if (!isMountedRef.current) return;
        setSummaries((current) =>
          current.map((item) =>
            item.id === id ? { ...item, thumbnail, thumbnailKey: item.imageKey } : item
          )
        );
      })().catch(() => {
        // Move on to the next one; this card keeps its placeholder.
        if (isMountedRef.current) setFailedThumbnailIds((current) => new Set(current).add(id));
      });
    });
  }, [missingThumbnailId, summaries]);

  const items = useMemo<RecentEdit[]>(
    () =>
      summaries
        .filter((summary) => !hiddenIds.has(summary.id))
        .map((summary) => ({
          summary,
          thumbnailUrl: thumbnailUrls.get(summary.id) ?? null,
          isOpenElsewhere: claimedIds.has(summary.id),
        })),
    [claimedIds, hiddenIds, summaries, thumbnailUrls]
  );

  const offerUndo = useCallback(
    (message: string) => {
      showToast(message, 'info', {
        durationMs: UNDO_TOAST_MS,
        action: {
          label: 'Undo',
          onClick: () => {
            removal.undo();
            dismissToast();
          },
        },
      });
    },
    [dismissToast, removal, showToast]
  );

  const remove = useCallback(
    (id: string) => {
      removal.schedule([id]);
      offerUndo('Removed from recent edits.');
    },
    [offerUndo, removal]
  );

  const clearAll = useCallback(() => {
    const ids = items.filter((item) => !item.isOpenElsewhere).map((item) => item.summary.id);
    if (!ids.length) return;
    removal.schedule(ids);
    offerUndo(formatClearAllMessage(ids.length, items.length - ids.length));
  }, [items, offerUndo, removal]);

  const totalBytes = items.reduce((total, item) => total + item.summary.byteSize, 0);

  return { items, isLoading, now, totalBytes, remove, clearAll, refresh };
};

export default useRecentEdits;
