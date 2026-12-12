// Tracks which image snapshot (original or cropped) belongs to each history entry, keeps the
// working image in step with undo/redo, and exposes the commit that records a shape + image change.
import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AnnotationShape, CropRect, ImageSnapshot } from '@/types/annotation';
import type { EditorMode } from '../types';
import type { CropInteractionState } from './useCropMode';
import type { WorkingImage } from './useWorkingImage';
import {
  disposeRemovedKeyframes,
  trimCropKeyframes,
  type ImageKeyframe,
} from '../utils/imageKeyframes';

interface UseImageKeyframesParams {
  working: WorkingImage;
  history: AnnotationShape[][];
  historyIndex: number;
  commitShapes: (shapes: AnnotationShape[]) => void;
  sourceImage: HTMLImageElement | null;
  initialSourceSnapshot: ImageSnapshot | null;
  setMode: Dispatch<SetStateAction<EditorMode>>;
  setCropDraft: Dispatch<SetStateAction<CropRect | null>>;
  cropInteractionRef: MutableRefObject<CropInteractionState | null>;
}

export interface UseImageKeyframesReturn {
  /** The current keyframes (history index to image snapshot), oldest first. */
  getKeyframes: () => readonly ImageKeyframe[];
  /** Swap the keyframe list, disposing snapshots that are no longer referenced. */
  replaceKeyframes: (nextKeyframes: ImageKeyframe[]) => void;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
}

const useImageKeyframes = ({
  working,
  history,
  historyIndex,
  commitShapes,
  sourceImage,
  initialSourceSnapshot,
  setMode,
  setCropDraft,
  cropInteractionRef,
}: UseImageKeyframesParams): UseImageKeyframesReturn => {
  const {
    workingImageRef,
    workingObjectUrlRef,
    workingPreviewUrlRef,
    workingSnapshotOwnsUrlsRef,
    setWorkingImageSize,
    activateSnapshot,
    buildImageSnapshot,
  } = working;
  const imageKeyframesRef = useRef<ImageKeyframe[]>([]);

  const getKeyframes = useCallback(() => imageKeyframesRef.current, []);

  const replaceKeyframes = useCallback((nextKeyframes: ImageKeyframe[]) => {
    const previousKeyframes = imageKeyframesRef.current;
    imageKeyframesRef.current = nextKeyframes;
    disposeRemovedKeyframes(previousKeyframes, nextKeyframes);
  }, []);

  useEffect(() => {
    if (!sourceImage || !initialSourceSnapshot) return;

    void activateSnapshot(initialSourceSnapshot, sourceImage);
    setMode('edit');

    replaceKeyframes([{ historyIndex: 0, snapshot: initialSourceSnapshot, isCrop: false }]);

    setCropDraft(null);
    cropInteractionRef.current = null;
  }, [
    activateSnapshot,
    initialSourceSnapshot,
    sourceImage,
    replaceKeyframes,
    setMode,
    setCropDraft,
    cropInteractionRef,
  ]);

  useEffect(
    () => () => {
      disposeRemovedKeyframes(imageKeyframesRef.current, []);
    },
    []
  );

  const commitShapesWithImage = useCallback(
    (nextShapes: AnnotationShape[], snapshotOverride?: ImageSnapshot, isCropSnapshot = false) => {
      const snapshot = snapshotOverride ?? buildImageSnapshot();
      const nextHistoryIndex = Math.max(0, historyIndex + 1);
      commitShapes(nextShapes);

      const trimmed = imageKeyframesRef.current.filter(
        (keyframe) => keyframe.historyIndex <= historyIndex
      );

      const nextKeyframes = trimCropKeyframes([
        ...trimmed,
        { historyIndex: nextHistoryIndex, snapshot, isCrop: isCropSnapshot },
      ]);

      replaceKeyframes(nextKeyframes);
    },
    [buildImageSnapshot, commitShapes, historyIndex, replaceKeyframes]
  );

  useEffect(() => {
    if (history.length === 0) {
      replaceKeyframes([]);
      return;
    }

    const filtered = imageKeyframesRef.current.filter(
      (keyframe) => keyframe.historyIndex < history.length
    );

    const nextKeyframes = filtered.length
      ? filtered
      : [
          {
            historyIndex: 0,
            snapshot: buildImageSnapshot(),
            isCrop: false,
          },
        ];

    replaceKeyframes(nextKeyframes);
  }, [buildImageSnapshot, history.length, replaceKeyframes]);

  useEffect(() => {
    if (historyIndex < 0) return;
    const keyframes = imageKeyframesRef.current;
    if (!keyframes.length) return;

    let active = keyframes[0];
    for (const keyframe of keyframes) {
      if (keyframe.historyIndex <= historyIndex) {
        active = keyframe;
      } else {
        break;
      }
    }

    if (
      active.snapshot.objectUrl === workingObjectUrlRef.current &&
      active.snapshot.previewUrl === workingPreviewUrlRef.current &&
      workingImageRef.current
    ) {
      setWorkingImageSize(active.snapshot.imageSize);
      workingSnapshotOwnsUrlsRef.current = active.snapshot.revokeUrls;
      return;
    }

    void activateSnapshot(active.snapshot);
  }, [
    activateSnapshot,
    historyIndex,
    setWorkingImageSize,
    workingImageRef,
    workingObjectUrlRef,
    workingPreviewUrlRef,
    workingSnapshotOwnsUrlsRef,
  ]);

  return { getKeyframes, replaceKeyframes, commitShapesWithImage };
};

export default useImageKeyframes;
