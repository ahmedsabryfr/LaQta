// Recent edits on the start screen: removal with an Undo window, and the text on each card.
// Framework-free so it can be tested; useRecentEdits wires it to React and IndexedDB.
import type { StoredSessionSummary } from './editorSession';

export interface DeferredRemovalOptions {
  delayMs: number;
  /** Deletes for good. Runs once the Undo window has passed, or on flush. */
  commit: (ids: string[]) => void;
  /** Called whenever the set of hidden ids changes. */
  onChange?: (hiddenIds: ReadonlySet<string>) => void;
  setTimer?: (task: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface DeferredRemoval {
  /** Hides `ids` now and deletes them after the delay. An earlier pending removal commits first. */
  schedule: (ids: readonly string[]) => void;
  /** Brings the pending ids back; false when nothing was pending. */
  undo: () => boolean;
  /** Commits the pending removal now (leaving the page, opening an edit). */
  flush: () => void;
  hiddenIds: () => ReadonlySet<string>;
}

export const createDeferredRemoval = ({
  delayMs,
  commit,
  onChange,
  setTimer = (task, ms) => setTimeout(task, ms),
  clearTimer = (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}: DeferredRemovalOptions): DeferredRemoval => {
  let pending: { ids: string[]; timer: unknown } | null = null;
  let hidden = new Set<string>();

  const setHidden = (next: Set<string>) => {
    hidden = next;
    onChange?.(hidden);
  };

  const flush = () => {
    if (!pending) return;
    const { ids, timer } = pending;
    pending = null;
    clearTimer(timer);
    commit(ids);
  };

  return {
    schedule: (ids) => {
      if (!ids.length) return;
      flush();
      const timer = setTimer(flush, delayMs);
      pending = { ids: [...ids], timer };
      setHidden(new Set([...hidden, ...ids]));
    },
    undo: () => {
      if (!pending) return false;
      const { ids, timer } = pending;
      pending = null;
      clearTimer(timer);
      const next = new Set(hidden);
      for (const id of ids) next.delete(id);
      setHidden(next);
      return true;
    },
    flush,
    hiddenIds: () => hidden,
  };
};

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago". */
export const formatRelativeTime = (timestamp: number, now: number) => {
  const elapsed = Math.max(0, now - timestamp);
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;
  const days = Math.floor(elapsed / DAY);
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

/** "1.2 MB", "840 KB". */
export const formatBytes = (bytes: number) => {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

/** Second line of a card: where it came from and its size, e.g. "github.com · 2880 × 1800". */
export const formatRecentSource = (summary: StoredSessionSummary) => {
  const parts: string[] = [];
  if (summary.boardItemCount) parts.push(`Board · ${summary.boardItemCount} images`);
  else if (summary.domain) parts.push(summary.domain);
  if (summary.imageWidth > 0 && summary.imageHeight > 0) {
    parts.push(`${summary.imageWidth} × ${summary.imageHeight}`);
  }
  return parts.join(' · ');
};

/** Third line: "5 annotations · 2 min ago". */
export const formatRecentDetail = (summary: StoredSessionSummary, now: number) => {
  const count = summary.shapeCount;
  const annotations =
    count === 0 ? 'No annotations' : `${count} annotation${count === 1 ? '' : 's'}`;
  return `${annotations} · ${formatRelativeTime(summary.updatedAt, now)}`;
};

/** "Cleared 7 recent edits. Kept 2 open in other tabs." */
export const formatClearAllMessage = (cleared: number, keptOpenElsewhere: number) => {
  const clearedText = `Cleared ${cleared} recent edit${cleared === 1 ? '' : 's'}.`;
  if (keptOpenElsewhere <= 0) return clearedText;
  return `${clearedText} Kept ${keptOpenElsewhere} open in ${
    keptOpenElsewhere === 1 ? 'another tab' : 'other tabs'
  }.`;
};
