// Image keyframes: which image snapshot (original or cropped) is active at each history index,
// plus the bounded-memory trimming and URL disposal that goes with them.
import type { ImageSnapshot } from '@/types/annotation';
import { MAX_CROP_SNAPSHOT_PIXELS } from '@/shared/canvasLimits';
import { disposeImageSnapshot } from './imageSources';

export interface ImageKeyframe {
  historyIndex: number;
  snapshot: ImageSnapshot;
  isCrop: boolean;
}

const MAX_CROP_SNAPSHOTS = 3;

export const trimCropKeyframes = (keyframes: ImageKeyframe[]) => {
  const cropFrames = keyframes.filter((keyframe) => keyframe.isCrop);
  let retainedCropCount = cropFrames.length;
  let retainedCropPixels = cropFrames.reduce(
    (total, keyframe) =>
      total + keyframe.snapshot.imageSize.width * keyframe.snapshot.imageSize.height,
    0
  );
  const historyIndexesToDrop = new Set<number>();

  for (const keyframe of cropFrames) {
    if (retainedCropCount <= MAX_CROP_SNAPSHOTS && retainedCropPixels <= MAX_CROP_SNAPSHOT_PIXELS) {
      break;
    }

    historyIndexesToDrop.add(keyframe.historyIndex);
    retainedCropCount -= 1;
    retainedCropPixels -= keyframe.snapshot.imageSize.width * keyframe.snapshot.imageSize.height;
  }

  if (!historyIndexesToDrop.size) {
    return keyframes;
  }

  return keyframes.filter((keyframe) => !historyIndexesToDrop.has(keyframe.historyIndex));
};

export const disposeRemovedKeyframes = (
  previousKeyframes: ImageKeyframe[],
  nextKeyframes: ImageKeyframe[]
) => {
  for (const keyframe of previousKeyframes) {
    const stillReferenced = nextKeyframes.some(
      (nextKeyframe) =>
        nextKeyframe.snapshot.objectUrl === keyframe.snapshot.objectUrl &&
        nextKeyframe.snapshot.previewUrl === keyframe.snapshot.previewUrl
    );

    if (!stillReferenced) {
      disposeImageSnapshot(keyframe.snapshot);
    }
  }
};
