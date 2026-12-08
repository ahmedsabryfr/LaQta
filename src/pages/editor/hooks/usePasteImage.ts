// Pastes clipboard images into the editor (or into the multi-image arrange step), from Ctrl/Cmd+V
// or from the start screen's Paste button.
import { useCallback, useEffect } from 'react';
import type { EditorMode, UseImagePayloadReturn, ShowToast } from '../types';

const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(
    target.closest('input, textarea, [contenteditable="true"]') || target.isContentEditable
  );
};

const getClipboardImage = (event: ClipboardEvent) => {
  const items = Array.from(event.clipboardData?.items ?? []);
  const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
  return imageItem?.getAsFile() ?? null;
};

const getImageExtension = (mime: string) => {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
  return 'png';
};

interface UsePasteImageParams {
  mode: EditorMode;
  status: UseImagePayloadReturn['status'];
  workingImage: HTMLImageElement | null;
  addMultiImageBlob: (
    blob: Blob,
    filename: string,
    source: 'file' | 'clipboard' | 'capture'
  ) => Promise<boolean>;
  loadImageBlob: UseImagePayloadReturn['loadImageBlob'];
  showToast: ShowToast;
}

const usePasteImage = ({
  mode,
  status,
  workingImage,
  addMultiImageBlob,
  loadImageBlob,
  showToast,
}: UsePasteImageParams) => {
  const pasteBlob = useCallback(
    (clipboardImage: Blob) => {
      if (mode === 'arrange') {
        void addMultiImageBlob(
          clipboardImage,
          `clipboard-${Date.now()}.${getImageExtension(clipboardImage.type || 'image/png')}`,
          'clipboard'
        ).then((didAdd) => {
          showToast(
            didAdd ? 'Image added from clipboard.' : 'Failed to add pasted image.',
            didAdd ? 'success' : 'error'
          );
        });
        return;
      }

      if (status !== 'empty' || workingImage) {
        showToast(
          'Paste works only when the editor is empty. Reset or open a new image first.',
          'info'
        );
        return;
      }

      const mime = clipboardImage.type || 'image/png';
      const filename = `clipboard-${Date.now()}.${getImageExtension(mime)}`;

      void loadImageBlob(clipboardImage, {
        mime,
        filename,
        captureScale: 1,
      }).then((didLoad) => {
        if (didLoad) {
          showToast('Image pasted from clipboard.', 'success');
        } else {
          showToast('Failed to paste image.', 'error');
        }
      });
    },
    [addMultiImageBlob, loadImageBlob, mode, showToast, status, workingImage]
  );

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      const clipboardImage = getClipboardImage(event);
      if (!clipboardImage) {
        return;
      }

      event.preventDefault();
      pasteBlob(clipboardImage);
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [pasteBlob]);

  /**
   * The Paste button. Reading the clipboard needs the browser's permission prompt (the extension
   * does not ask for clipboardRead up front), so a refusal points to the shortcut instead.
   */
  const pasteFromClipboard = useCallback(async () => {
    const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const type = item.types.find((candidate) => candidate.startsWith('image/'));
        if (type) {
          pasteBlob(await item.getType(type));
          return;
        }
      }
      showToast('No image on the clipboard. Copy one first.', 'info');
    } catch {
      showToast(`Could not read the clipboard. Press ${shortcut} to paste instead.`, 'info');
    }
  }, [pasteBlob, showToast]);

  return { pasteFromClipboard };
};

export default usePasteImage;
