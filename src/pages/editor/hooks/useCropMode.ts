// Crop tool: draft rect + aspect state, pointer interactions, apply/cancel, and the Enter-to-apply key.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ZOOM_FIT, type ZoomState } from '../utils/zoomMath';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import type {
  AnnotationShape,
  AnnotationTool,
  CropAspect,
  CropRect,
  ImageSnapshot,
} from '@/types/annotation';
import type { ShowToast } from '../types';
import type { WorkingImage } from './useWorkingImage';
import { clamp } from '../utils/editorMath';
import { canvasToBlob, createPreviewUrl, loadImageFromUrl } from '../utils/imageSources';
import {
  createCropRectFromPoints,
  cropAndRebaseShapes,
  getAspectRatioValue,
  getCropHandleAtPoint,
  isPointInCropRect,
  moveCropRect,
  normalizeCropRect,
  reflowCropRectToAspect,
  resizeCropRect,
  snapCropRect,
  type CropHandle,
} from '../utils/cropUtils';

export interface CropInteractionState {
  mode: 'drawing' | 'moving' | 'resizing';
  startPoint: { x: number; y: number };
  startRect: CropRect | null;
  handle?: CropHandle;
}

export interface CropState {
  cropDraft: CropRect | null;
  setCropDraft: Dispatch<SetStateAction<CropRect | null>>;
  cropAspect: CropAspect;
  setCropAspect: Dispatch<SetStateAction<CropAspect>>;
  cropInteractionRef: MutableRefObject<CropInteractionState | null>;
}

/** Crop draft state, created early so the image-keyframe sync can reset it. */
export const useCropState = (): CropState => {
  const cropInteractionRef = useRef<CropInteractionState | null>(null);
  const [cropDraft, setCropDraft] = useState<CropRect | null>(null);
  const [cropAspect, setCropAspect] = useState<CropAspect>('free');

  return { cropDraft, setCropDraft, cropAspect, setCropAspect, cropInteractionRef };
};

interface UseCropModeParams {
  crop: CropState;
  working: WorkingImage;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
  tool: AnnotationTool;
  isCropTool: boolean;
  setTool: (tool: AnnotationTool) => void;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setZoom: Dispatch<SetStateAction<ZoomState>>;
  showToast: ShowToast;
  isPanning: boolean;
  displayScale: number;
}

export interface UseCropModeReturn {
  handleCropAspectChange: (nextAspect: CropAspect) => void;
  handleCropMouseDown: (event: KonvaEventObject<MouseEvent>) => void;
  handleCropMouseMove: (event: KonvaEventObject<MouseEvent>) => void;
  handleCropMouseUp: () => void;
  handleApplyCrop: () => Promise<void>;
  handleCancelCrop: () => void;
}

const useCropMode = ({
  crop,
  working,
  shapesRef,
  commitShapesWithImage,
  tool,
  isCropTool,
  setTool,
  setSelectedId,
  setZoom,
  showToast,
  isPanning,
  displayScale,
}: UseCropModeParams): UseCropModeReturn => {
  const { cropDraft, setCropDraft, cropAspect, setCropAspect, cropInteractionRef } = crop;
  const {
    workingImage,
    workingImageSize,
    setWorkingImage,
    setWorkingImageSize,
    setWorkingObjectUrl,
    setWorkingPreviewUrl,
    workingSnapshotOwnsUrlsRef,
  } = working;

  const getImagePointFromEvent = (event: KonvaEventObject<MouseEvent>) => {
    const stage = event.target?.getStage?.();
    if (!stage || !workingImageSize.width || !workingImageSize.height) return null;
    const pointer = stage.getPointerPosition();
    if (!pointer || !displayScale) return null;
    return {
      x: clamp(pointer.x / displayScale, 0, workingImageSize.width),
      y: clamp(pointer.y / displayScale, 0, workingImageSize.height),
    };
  };

  const getCropAspectRatio = () => getAspectRatioValue(cropAspect, workingImageSize);

  const handleCropAspectChange = useCallback(
    (nextAspect: CropAspect) => {
      setCropAspect(nextAspect);
      setCropDraft((prev) => {
        if (!prev) return prev;
        const nextAspectRatio = getAspectRatioValue(nextAspect, workingImageSize);
        if (!nextAspectRatio) return prev;
        return reflowCropRectToAspect(prev, nextAspectRatio, workingImageSize);
      });
      cropInteractionRef.current = null;
    },
    [workingImageSize, setCropAspect, setCropDraft, cropInteractionRef]
  );

  const handleCropMouseDown = (event: KonvaEventObject<MouseEvent>) => {
    if (isPanning || !workingImage) return;
    const point = getImagePointFromEvent(event);
    if (!point) return;

    const aspectRatio = getCropAspectRatio();
    const handleThreshold = 10 / Math.max(displayScale, 0.0001);

    if (!cropDraft) {
      const nextRect = createCropRectFromPoints(
        point.x,
        point.y,
        point.x + 1,
        point.y + 1,
        aspectRatio,
        workingImageSize
      );
      setCropDraft(nextRect);
      cropInteractionRef.current = {
        mode: 'drawing',
        startPoint: point,
        startRect: null,
      };
      return;
    }

    const hitHandle = getCropHandleAtPoint(cropDraft, point.x, point.y, handleThreshold);
    if (hitHandle) {
      cropInteractionRef.current = {
        mode: 'resizing',
        startPoint: point,
        startRect: cropDraft,
        handle: hitHandle,
      };
      return;
    }

    if (isPointInCropRect(cropDraft, point.x, point.y)) {
      cropInteractionRef.current = {
        mode: 'moving',
        startPoint: point,
        startRect: cropDraft,
      };
      return;
    }

    const nextRect = createCropRectFromPoints(
      point.x,
      point.y,
      point.x + 1,
      point.y + 1,
      aspectRatio,
      workingImageSize
    );
    setCropDraft(nextRect);
    cropInteractionRef.current = {
      mode: 'drawing',
      startPoint: point,
      startRect: null,
    };
  };

  const handleCropMouseMove = (event: KonvaEventObject<MouseEvent>) => {
    const interaction = cropInteractionRef.current;
    if (!interaction) return;
    const point = getImagePointFromEvent(event);
    if (!point) return;

    const aspectRatio = getCropAspectRatio();

    if (interaction.mode === 'drawing') {
      const nextRect = createCropRectFromPoints(
        interaction.startPoint.x,
        interaction.startPoint.y,
        point.x,
        point.y,
        aspectRatio,
        workingImageSize
      );
      setCropDraft(nextRect);
      return;
    }

    if (!interaction.startRect) return;

    if (interaction.mode === 'moving') {
      const deltaX = point.x - interaction.startPoint.x;
      const deltaY = point.y - interaction.startPoint.y;
      setCropDraft(moveCropRect(interaction.startRect, deltaX, deltaY, workingImageSize));
      return;
    }

    if (interaction.mode === 'resizing' && interaction.handle) {
      setCropDraft(
        resizeCropRect(
          interaction.startRect,
          interaction.handle,
          point.x,
          point.y,
          aspectRatio,
          workingImageSize
        )
      );
    }
  };

  const handleCropMouseUp = () => {
    setCropDraft((prev) => (prev ? normalizeCropRect(prev, workingImageSize) : prev));
    cropInteractionRef.current = null;
  };

  const handleApplyCrop = async () => {
    if (!workingImage || !cropDraft) return;

    const canvas = document.createElement('canvas');
    let objectUrl: string | null = null;
    let previewObjectUrl: string | null = null;

    try {
      // Whole-pixel rect, so the copy below is one to one: the cropped image is an exact
      // sub-image of the current one and shapes move by the same integer offset.
      const nextCrop = snapCropRect(
        normalizeCropRect(cropDraft, workingImageSize),
        workingImageSize
      );
      const targetWidth = nextCrop.width;
      const targetHeight = nextCrop.height;
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) return;

      context.imageSmoothingEnabled = false;
      context.drawImage(
        workingImage,
        nextCrop.x,
        nextCrop.y,
        targetWidth,
        targetHeight,
        0,
        0,
        targetWidth,
        targetHeight
      );

      // PNG whatever the source format: re-encoding a JPEG would lose detail on every crop.
      // The export still uses the format chosen in the saving options.
      const nextBlob = await canvasToBlob(canvas, 'image/png');
      objectUrl = URL.createObjectURL(nextBlob);
      const nextImage = await loadImageFromUrl(objectUrl);
      previewObjectUrl = await createPreviewUrl(nextImage, {
        width: targetWidth,
        height: targetHeight,
      });

      const nextShapes = cropAndRebaseShapes(shapesRef.current, nextCrop);
      const nextSnapshot: ImageSnapshot = {
        objectUrl,
        previewUrl: previewObjectUrl,
        imageSize: { width: targetWidth, height: targetHeight },
        revokeUrls: true,
      };

      setWorkingImage(nextImage);
      setWorkingImageSize({ width: targetWidth, height: targetHeight });
      setWorkingObjectUrl(objectUrl);
      setWorkingPreviewUrl(previewObjectUrl);
      workingSnapshotOwnsUrlsRef.current = true;
      commitShapesWithImage(nextShapes, nextSnapshot, true);
      objectUrl = null;
      previewObjectUrl = null;
      setSelectedId(null);
      setCropDraft(null);
      cropInteractionRef.current = null;
      setZoom(ZOOM_FIT);
      setTool('select');
      showToast('Crop applied', 'success');
    } catch (error) {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
      console.error('Failed to apply crop:', error);
      showToast('Failed to apply crop', 'error');
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  };

  const handleCancelCrop = () => {
    setCropDraft(null);
    cropInteractionRef.current = null;
    setTool('select');
  };

  // Latest-callback ref so the key listener below always applies with fresh state without
  // re-subscribing on every render.
  const applyCropRef = useRef(handleApplyCrop);
  useEffect(() => {
    applyCropRef.current = handleApplyCrop;
  });

  useEffect(() => {
    if (!isCropTool) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;
      if (
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        tagName === 'BUTTON' ||
        tagName === 'A' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        void applyCropRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCropTool, cropDraft, workingImage, workingImageSize.width, workingImageSize.height]);

  useEffect(() => {
    if (tool === 'crop') {
      setSelectedId(null);
      return;
    }
    setCropDraft(null);
    cropInteractionRef.current = null;
  }, [tool, setSelectedId, setCropDraft, cropInteractionRef]);

  return {
    handleCropAspectChange,
    handleCropMouseDown,
    handleCropMouseMove,
    handleCropMouseUp,
    handleApplyCrop,
    handleCancelCrop,
  };
};

export default useCropMode;
