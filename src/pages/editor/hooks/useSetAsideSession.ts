// Close image and Edit layout set the open session aside instead of asking for confirmation:
// the autosave keeps it and a toast offers Undo, which reopens it at once. Afterwards it stays in
// Recent edits, unless the request says it is not worth keeping (an Edit layout board with no
// annotations, which recomposing makes again); that one is deleted once Undo has passed.
import { useCallback, useEffect, useRef } from 'react';
import type { ImagePayload } from '@/types/annotation';
import type { ShowToast } from '../types';
import { deleteSession } from '../utils/sessionStore';
import { UNDO_TOAST_MS } from './useExportActions';

interface UseSetAsideSessionParams {
  /** The open session's id; a different one means the user moved on. */
  activeSessionId: string | null;
  restoreSessionById: (id: string, payloadOverrides?: Partial<ImagePayload>) => Promise<boolean>;
  showToast: ShowToast;
  dismissToast: () => void;
}

interface SetAsideRequest {
  id: string;
  message: string;
  /** Details the stored session drops, put back on Undo. */
  payloadOverrides?: Partial<ImagePayload>;
  /** Runs after Undo brought the session back. */
  onRestored?: () => void;
  /** Keep it in Recent edits once Undo has passed (default), or delete it. */
  keepInRecents?: boolean;
}

interface PendingSession {
  id: string;
  timer: number;
  keepInRecents: boolean;
}

const useSetAsideSession = ({
  activeSessionId,
  restoreSessionById,
  showToast,
  dismissToast,
}: UseSetAsideSessionParams) => {
  const pendingRef = useRef<PendingSession | null>(null);

  /** Ends the Undo window; the session stays in Recent edits unless it was not worth keeping. */
  const discardPending = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    window.clearTimeout(pending.timer);
    if (!pending.keepInRecents) void deleteSession(pending.id).catch(() => undefined);
  }, []);

  const setAside = useCallback(
    ({ id, message, payloadOverrides, onRestored, keepInRecents = true }: SetAsideRequest) => {
      discardPending();
      const timer = window.setTimeout(discardPending, UNDO_TOAST_MS);
      pendingRef.current = { id, timer, keepInRecents };
      showToast(message, 'info', {
        durationMs: UNDO_TOAST_MS,
        action: {
          label: 'Undo',
          onClick: () => {
            const pending = pendingRef.current;
            if (!pending || pending.id !== id) return;
            pendingRef.current = null;
            window.clearTimeout(pending.timer);
            dismissToast();
            void restoreSessionById(id, payloadOverrides).then((didRestore) => {
              if (didRestore) onRestored?.();
              else showToast('Could not bring the image back.', 'error');
            });
          },
        },
      });
    },
    [discardPending, dismissToast, restoreSessionById, showToast]
  );

  // Opening another image ends the Undo window.
  useEffect(() => {
    const pending = pendingRef.current;
    if (pending && activeSessionId && activeSessionId !== pending.id) {
      discardPending();
      dismissToast();
    }
  }, [activeSessionId, discardPending, dismissToast]);

  // Leaving the page ends it too. A closed image is not reopened on reload either way: closing
  // it cleared the tab's session, so the reload shows the start screen.
  useEffect(() => {
    window.addEventListener('pagehide', discardPending);
    return () => window.removeEventListener('pagehide', discardPending);
  }, [discardPending]);

  return { setAside, discardPending };
};

export default useSetAsideSession;
