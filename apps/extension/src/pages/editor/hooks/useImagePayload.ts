import { useCallback, useEffect, useRef, useState } from 'react';
import { EDITOR_PAYLOAD_STORAGE_KEY, MINIMAP_WIDTH } from '../constants';
import type { ImagePayload, ImageSize } from '@/types/annotation';
import { SESSION_RETENTION, createSessionId } from '../utils/editorSession';
import { deleteSession, loadSession, pruneSessions } from '../utils/sessionStore';
import { claimSession, getClaimedSessionIds, releaseSessionClaim } from '../utils/sessionLocks';
import type {
  EditorSessionInfo,
  LoadImageSessionOptions,
  OpenSessionResult,
  UseImagePayloadProps,
  UseImagePayloadReturn,
} from '../types';

/**
 * The session this tab has open, kept in sessionStorage: it survives a reload (and Chrome's
 * reopen-closed-tab) but not a new tab, so a reload brings the work back while a fresh editor
 * tab shows the start screen.
 */
const TAB_SESSION_KEY = 'laqta-editor-tab-session';
/** How long a reload waits for the old page to let go of its session. */
const RELOAD_CLAIM_WAIT_MS = 1500;

const readTabSessionId = () => {
  try {
    return window.sessionStorage.getItem(TAB_SESSION_KEY);
  } catch {
    return null;
  }
};

const writeTabSessionId = (id: string | null) => {
  try {
    if (id) window.sessionStorage.setItem(TAB_SESSION_KEY, id);
    else window.sessionStorage.removeItem(TAB_SESSION_KEY);
  } catch {
    // Storage blocked: a reload shows the start screen instead of the open image.
  }
};

/** Drops what retention no longer keeps, sparing every session open in some tab. */
const pruneOnOpen = async (extraKeepIds: readonly string[] = []) => {
  try {
    const claimed = await getClaimedSessionIds();
    await pruneSessions(SESSION_RETENTION, [...claimed, ...extraKeepIds]);
  } catch (error) {
    console.warn('Could not prune saved editor sessions:', error);
  }
};

const blobToObjectUrl = (blob: Blob) => URL.createObjectURL(blob);

const base64ToBlob = (base64: string, mime: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mime });
};

const loadImageFromUrl = (sourceUrl: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image'));
    image.src = sourceUrl;
  });

const canvasToBlob = (canvas: HTMLCanvasElement, mime = 'image/png', quality?: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }

        reject(new Error('Failed to create preview blob'));
      },
      mime,
      quality
    );
  });

const createPreviewUrl = async (image: HTMLImageElement) => {
  const width = Math.max(1, Math.min(image.naturalWidth, MINIMAP_WIDTH));
  const height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  try {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to create preview context');
    }

    context.drawImage(image, 0, 0, width, height);
    const blob = await canvasToBlob(canvas, 'image/png');
    return blobToObjectUrl(blob);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
};

const stripPayloadBase64 = (payload: ImagePayload): ImagePayload => ({
  ...payload,
  base64: undefined,
});

const useImagePayload = ({
  resetHistory,
  restoreHistory,
}: UseImagePayloadProps): UseImagePayloadReturn => {
  const [payload, setPayload] = useState<ImagePayload | null>(null);
  const [session, setSession] = useState<EditorSessionInfo | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty'>('loading');
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<ImageSize>({ width: 0, height: 0 });
  const isMountedRef = useRef(true);
  const sourceUrlRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const replaceManagedUrls = useCallback(
    (nextSourceUrl: string | null, nextPreviewUrl: string | null) => {
      if (sourceUrlRef.current && sourceUrlRef.current !== nextSourceUrl) {
        URL.revokeObjectURL(sourceUrlRef.current);
      }
      if (previewUrlRef.current && previewUrlRef.current !== nextPreviewUrl) {
        URL.revokeObjectURL(previewUrlRef.current);
      }

      sourceUrlRef.current = nextSourceUrl;
      previewUrlRef.current = nextPreviewUrl;
      setSourceUrl(nextSourceUrl);
      setPreviewUrl(nextPreviewUrl);
    },
    []
  );

  const loadImageBlob = useCallback(
    async (
      blob: Blob,
      payloadOverrides: Partial<ImagePayload> = {},
      options: LoadImageSessionOptions = {}
    ) => {
      setStatus('loading');
      const nextSourceUrl = blobToObjectUrl(blob);

      try {
        const nextImage = await loadImageFromUrl(nextSourceUrl);
        const nextPreviewUrl = await createPreviewUrl(nextImage);

        if (!isMountedRef.current) {
          URL.revokeObjectURL(nextSourceUrl);
          URL.revokeObjectURL(nextPreviewUrl);
          return false;
        }

        replaceManagedUrls(nextSourceUrl, nextPreviewUrl);
        // A capture payload carries its CSS size in `width`; the loaded bitmap overwrites it
        // below, so derive the pixel density now, while both sizes are still known.
        const cssWidth = payloadOverrides.width ?? 0;
        const pixelDensity =
          payloadOverrides.pixelDensity ??
          (cssWidth > 0 ? nextImage.naturalWidth / cssWidth : undefined);
        setPayload({
          ...payloadOverrides,
          pixelDensity,
          mime: payloadOverrides.mime || blob.type || 'image/png',
          width: nextImage.naturalWidth,
          height: nextImage.naturalHeight,
          // Local and clipboard imports have no capture metadata, so framing starts from the neutral 1x baseline.
          captureScale: payloadOverrides.captureScale ?? 1,
        });
        setImage(nextImage);
        setImageSize({ width: nextImage.naturalWidth, height: nextImage.naturalHeight });
        setStatus('ready');
        const { restore } = options;
        let nextSession: EditorSessionInfo;
        if (restore) {
          restoreHistory(restore.history, restore.historyIndex);
          nextSession = restore.asCopy
            ? {
                id: createSessionId(),
                restored: false,
                createdAt: Date.now(),
                hasUnexportedChanges: restore.hasUnexportedChanges,
              }
            : {
                id: restore.id,
                restored: true,
                createdAt: restore.createdAt,
                hasUnexportedChanges: restore.hasUnexportedChanges,
              };
        } else {
          resetHistory([]);
          nextSession = {
            id: createSessionId(),
            restored: false,
            createdAt: Date.now(),
            hasUnexportedChanges: false,
          };
        }
        setSession(nextSession);
        writeTabSessionId(nextSession.id);
        // A new id is never held elsewhere; a restored one was claimed before loading.
        if (!nextSession.restored) void claimSession(nextSession.id);
        return true;
      } catch (error) {
        URL.revokeObjectURL(nextSourceUrl);
        console.error('Failed to load image blob:', error);
        if (isMountedRef.current) {
          setStatus('empty');
        }
        return false;
      }
    },
    [replaceManagedUrls, resetHistory, restoreHistory]
  );

  const clearImagePayload = useCallback(() => {
    releaseSessionClaim();
    writeTabSessionId(null);
    replaceManagedUrls(null, null);
    setPayload(null);
    setImage(null);
    setImageSize({ width: 0, height: 0 });
    setSession(null);
    setStatus('empty');
  }, [replaceManagedUrls]);

  /**
   * Reopens a saved session. When another tab has it open, it opens as a copy with a new id, so
   * the two tabs never save over each other.
   */
  const openSession = useCallback(
    async (
      id: string,
      payloadOverrides?: Partial<ImagePayload>,
      claimWaitMs = 0
    ): Promise<OpenSessionResult> => {
      let saved;
      try {
        saved = await loadSession(id);
      } catch (error) {
        console.warn('Could not read the saved editor session:', error);
        return 'missing';
      }
      if (!saved) return 'missing';
      const claimed = await claimSession(saved.id, claimWaitMs);
      const didLoad = await loadImageBlob(
        saved.image,
        { ...saved.payload, ...payloadOverrides },
        {
          restore: {
            id: saved.id,
            createdAt: saved.createdAt,
            history: saved.history,
            historyIndex: saved.historyIndex,
            hasUnexportedChanges: saved.hasUnexportedChanges,
            asCopy: !claimed,
          },
        }
      );
      if (!didLoad) {
        if (claimed) {
          releaseSessionClaim();
          await deleteSession(saved.id).catch(() => undefined);
        }
        return 'missing';
      }
      return claimed ? 'opened' : 'copied';
    },
    [loadImageBlob]
  );
  /** Reopens a session set aside by Close image or Edit layout, for Undo. */
  const restoreSessionById = useCallback(
    async (id: string, payloadOverrides?: Partial<ImagePayload>) =>
      (await openSession(id, payloadOverrides)) !== 'missing',
    [openSession]
  );

  useEffect(() => {
    let active = true;
    isMountedRef.current = true;

    /** No new capture: reopen what this tab had open before a reload, else the start screen. */
    const restoreTabSession = async () => {
      const tabSessionId = readTabSessionId();
      const result =
        active && tabSessionId
          ? await openSession(tabSessionId, undefined, RELOAD_CLAIM_WAIT_MS)
          : 'missing';
      if (active && result === 'missing') {
        writeTabSessionId(null);
        setStatus('empty');
      }
    };

    const loadFromStorage = async () => {
      try {
        const storage = chrome.storage?.session || chrome.storage?.local;
        const result = storage ? await storage.get(EDITOR_PAYLOAD_STORAGE_KEY) : undefined;
        const stored = result?.[EDITOR_PAYLOAD_STORAGE_KEY] as ImagePayload | undefined;
        if (!storage || !stored?.base64) {
          await restoreTabSession();
        } else {
          // A new capture always opens fresh, never the tab's earlier session.
          const blob = base64ToBlob(stored.base64, stored.mime || 'image/png');
          const didLoad = await loadImageBlob(blob, stripPayloadBase64(stored));
          if (didLoad && active) {
            await storage.remove(EDITOR_PAYLOAD_STORAGE_KEY);
          }
        }
      } catch (error) {
        console.error('Failed to load annotation payload:', error);
        if (active) setStatus('empty');
      }
      // Prune on open, once this tab's own session (if any) is claimed and so kept.
      if (active) {
        const tabSessionId = readTabSessionId();
        void pruneOnOpen(tabSessionId ? [tabSessionId] : []);
      }
    };

    void loadFromStorage();

    return () => {
      active = false;
      isMountedRef.current = false;
      if (sourceUrlRef.current) {
        URL.revokeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [loadImageBlob, openSession]);

  return {
    payload,
    status,
    image,
    sourceUrl,
    previewUrl,
    imageSize,
    loadImageBlob,
    clearImagePayload,
    session,
    restoreSessionById,
    openSession,
  };
};

export default useImagePayload;
