// Capture progress record in chrome.storage.session (tiles done / total for one capture id).
// Dormant: updateCaptureProgressSession has no caller and nothing reads the record; only
// clearCaptureProgressSession runs, on cancel. Kept on purpose for a possible future progress UI.
// The "offscreen" names are stale: no offscreen document exists.
// See docs/architecture/messages.md#dormant-features.

const OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY = 'laqta-offscreen-capture-progress';

interface OffscreenCaptureSessionState {
  captureInProgress: boolean;
  captureId: string;
  tilesComplete: number;
  total: number;
  startedAt: number;
  updatedAt: number;
}

export const updateCaptureProgressSession = async (
  captureId: string,
  tilesComplete: number,
  total: number
): Promise<void> => {
  const existing = await chrome.storage.session.get(OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY);
  const current = existing?.[OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY] as
    OffscreenCaptureSessionState | undefined;

  if (current && current.captureId !== captureId) {
    return;
  }

  const nextState: OffscreenCaptureSessionState = {
    captureInProgress: true,
    captureId,
    tilesComplete,
    total,
    startedAt: current?.startedAt || Date.now(),
    updatedAt: Date.now(),
  };

  await chrome.storage.session.set({
    [OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY]: nextState,
  });
};

export const clearCaptureProgressSession = async (captureId?: string): Promise<void> => {
  if (captureId) {
    const existing = await chrome.storage.session.get(OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY);
    const current = existing?.[OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY] as
      OffscreenCaptureSessionState | undefined;
    if (current && current.captureId !== captureId) {
      return;
    }
  }

  await chrome.storage.session.remove(OFFSCREEN_CAPTURE_PROGRESS_STORAGE_KEY);
};
