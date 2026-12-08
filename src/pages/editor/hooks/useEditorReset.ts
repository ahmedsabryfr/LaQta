// Editor resets: Start over (back to the source image, as one undoable step), closing the image
// (set aside with Undo), and tearing down the working editor.
import { useCallback } from 'react';
import { ZOOM_FIT, type ZoomState } from '../utils/zoomMath';
import type { Dispatch, SetStateAction } from 'react';
import type { AnnotationShape, AnnotationTool, ImageSnapshot } from '@/types/annotation';
import type { EditorMode, ShowToast } from '../types';
import type { CropState } from './useCropMode';
import type { UseImageKeyframesReturn } from './useImageKeyframes';
import type { WorkingImage } from './useWorkingImage';

interface UseEditorResetParams {
  working: WorkingImage;
  crop: CropState;
  shapes: AnnotationShape[];
  initialSourceSnapshot: ImageSnapshot | null;
  replaceKeyframes: UseImageKeyframesReturn['replaceKeyframes'];
  resetHistory: (nextShapes?: AnnotationShape[]) => void;
  commitShapesWithImage: UseImageKeyframesReturn['commitShapesWithImage'];
  onUndo: () => void;
  clearImagePayload: () => void;
  clearMultiImageItems: () => void;
  resetTemporarySelect: () => void;
  setEditingTextShapeId: Dispatch<SetStateAction<string | null>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setTool: (tool: AnnotationTool) => void;
  setCursor: (cursor: string) => void;
  setZoom: Dispatch<SetStateAction<ZoomState>>;
  clearCalloutNumberOverride: () => void;
  /** Saves the open session now; resolves with its id. */
  flushSession: () => Promise<string | null>;
  /** Keeps a closed session for the Undo window. */
  setAsideSession: (request: { id: string; message: string }) => void;
  setMode: Dispatch<SetStateAction<EditorMode>>;
  showToast: ShowToast;
}

export interface UseEditorResetReturn {
  canClearAll: boolean;
  handleClearAll: () => void;
  handleCloseImage: () => Promise<void>;
  /** Drops the working image and editor state without touching the mode or multi-image items. */
  resetWorkingEditor: () => void;
}

const useEditorReset = ({
  working,
  crop,
  shapes,
  initialSourceSnapshot,
  replaceKeyframes,
  resetHistory,
  commitShapesWithImage,
  onUndo,
  clearImagePayload,
  clearMultiImageItems,
  resetTemporarySelect,
  setEditingTextShapeId,
  setSelectedId,
  setTool,
  setCursor,
  setZoom,
  clearCalloutNumberOverride,
  flushSession,
  setAsideSession,
  setMode,
  showToast,
}: UseEditorResetParams): UseEditorResetReturn => {
  const {
    workingImage,
    workingImageSize,
    workingObjectUrl,
    workingPreviewUrl,
    setWorkingImage,
    setWorkingImageSize,
    setWorkingObjectUrl,
    setWorkingPreviewUrl,
    workingImageRef,
    workingImageSizeRef,
    workingObjectUrlRef,
    workingPreviewUrlRef,
    workingSnapshotOwnsUrlsRef,
    snapshotActivationTokenRef,
  } = working;
  const { setCropDraft, setCropAspect, cropInteractionRef } = crop;

  const isAtInitialSnapshot =
    Boolean(initialSourceSnapshot) &&
    workingObjectUrl === initialSourceSnapshot?.objectUrl &&
    workingPreviewUrl === initialSourceSnapshot?.previewUrl &&
    workingImageSize.width === initialSourceSnapshot?.imageSize.width &&
    workingImageSize.height === initialSourceSnapshot?.imageSize.height;

  const canClearAll =
    Boolean(workingImage && initialSourceSnapshot) && (shapes.length > 0 || !isAtInitialSnapshot);

  /**
   * Back to the image as it was opened, without annotations or crops. It is one more history
   * step, so Undo (the toast's or Ctrl/Cmd + Z) brings everything back.
   */
  const handleClearAll = () => {
    if (!initialSourceSnapshot || !canClearAll) return;

    setCropDraft(null);
    cropInteractionRef.current = null;
    setEditingTextShapeId(null);
    setSelectedId(null);
    setTool('select');
    setZoom(ZOOM_FIT);
    commitShapesWithImage([], initialSourceSnapshot);
    showToast('Started over.', 'info', { action: { label: 'Undo', onClick: onUndo } });
  };

  const handleCloseImage = useCallback(async () => {
    if (!workingImage) {
      return;
    }

    // Save first, so Undo can bring back exactly what was open.
    const sessionId = await flushSession().catch(() => null);

    replaceKeyframes([]);

    snapshotActivationTokenRef.current += 1;
    cropInteractionRef.current = null;
    workingImageRef.current = null;
    workingImageSizeRef.current = { width: 0, height: 0 };
    workingObjectUrlRef.current = null;
    workingPreviewUrlRef.current = null;
    workingSnapshotOwnsUrlsRef.current = false;

    setCropDraft(null);
    setCropAspect('free');
    setEditingTextShapeId(null);
    setSelectedId(null);
    setTool('select');
    setCursor('default');
    setZoom(ZOOM_FIT);
    clearCalloutNumberOverride();
    resetTemporarySelect();
    setWorkingImage(null);
    setWorkingImageSize({ width: 0, height: 0 });
    setWorkingObjectUrl(null);
    setWorkingPreviewUrl(null);
    resetHistory([]);
    clearImagePayload();
    clearMultiImageItems();
    setMode('empty');
    if (sessionId) setAsideSession({ id: sessionId, message: 'Image closed.' });
    else showToast('Image closed.', 'success');
  }, [
    clearImagePayload,
    flushSession,
    setAsideSession,
    clearMultiImageItems,
    resetHistory,
    setCursor,
    setSelectedId,
    setTool,
    showToast,
    workingImage,
    // The remaining dependencies are stable (useState setters, refs, memoized callbacks).
    cropInteractionRef,
    replaceKeyframes,
    resetTemporarySelect,
    clearCalloutNumberOverride,
    setCropAspect,
    setCropDraft,
    setEditingTextShapeId,
    setMode,
    setWorkingImage,
    setWorkingImageSize,
    setWorkingObjectUrl,
    setWorkingPreviewUrl,
    setZoom,
    snapshotActivationTokenRef,
    workingImageRef,
    workingImageSizeRef,
    workingObjectUrlRef,
    workingPreviewUrlRef,
    workingSnapshotOwnsUrlsRef,
  ]);

  const resetWorkingEditor = useCallback(() => {
    replaceKeyframes([]);

    snapshotActivationTokenRef.current += 1;
    cropInteractionRef.current = null;
    workingImageRef.current = null;
    workingImageSizeRef.current = { width: 0, height: 0 };
    workingObjectUrlRef.current = null;
    workingPreviewUrlRef.current = null;
    workingSnapshotOwnsUrlsRef.current = false;

    setCropDraft(null);
    setCropAspect('free');
    setEditingTextShapeId(null);
    setSelectedId(null);
    setTool('select');
    setCursor('default');
    setZoom(ZOOM_FIT);
    clearCalloutNumberOverride();
    setWorkingImage(null);
    setWorkingImageSize({ width: 0, height: 0 });
    setWorkingObjectUrl(null);
    setWorkingPreviewUrl(null);
    resetHistory([]);
    clearImagePayload();
  }, [
    clearImagePayload,
    resetHistory,
    setCursor,
    setSelectedId,
    setTool,
    // The remaining dependencies are stable (useState setters, refs, memoized callbacks).
    cropInteractionRef,
    replaceKeyframes,
    clearCalloutNumberOverride,
    setCropAspect,
    setCropDraft,
    setEditingTextShapeId,
    setWorkingImage,
    setWorkingImageSize,
    setWorkingObjectUrl,
    setWorkingPreviewUrl,
    setZoom,
    snapshotActivationTokenRef,
    workingImageRef,
    workingImageSizeRef,
    workingObjectUrlRef,
    workingPreviewUrlRef,
    workingSnapshotOwnsUrlsRef,
  ]);

  return { canClearAll, handleClearAll, handleCloseImage, resetWorkingEditor };
};

export default useEditorReset;
