// Multi-image flow: file picking, the arrange-step settings, composing the board, and re-editing the layout.
import { useCallback, useState } from 'react';
import type { ComponentProps, Dispatch, SetStateAction } from 'react';
import MultiImageArrangeStep from '../MultiImageArrangeStep';
import type { ImagePayload, MultiImageCompositionSettings } from '@/types/annotation';
import type { EditorMode, UseImagePayloadReturn, ShowToast } from '../types';
import type useMultiImagePayload from './useMultiImagePayload';
import { DEFAULT_MULTI_IMAGE_SETTINGS } from '../constants';
import { composeMultiImage } from '../utils/multiImageComposer';

interface UseMultiImageSessionParams {
  mode: EditorMode;
  setMode: Dispatch<SetStateAction<EditorMode>>;
  workingImage: HTMLImageElement | null;
  loadImageBlob: UseImagePayloadReturn['loadImageBlob'];
  multiImage: ReturnType<typeof useMultiImagePayload>;
  resetWorkingEditor: () => void;
  /** The open image's composition, kept so Undo can bring Edit layout back. */
  composition: ImagePayload['composition'];
  /** Saves the open session now; resolves with its id. */
  flushSession: () => Promise<string | null>;
  setAsideSession: (request: {
    id: string;
    message: string;
    payloadOverrides?: Partial<ImagePayload>;
    keepInRecents?: boolean;
  }) => void;
  /** Whether the open board has annotations; a bare board is not kept in Recent edits. */
  hasAnnotations: boolean;
  showToast: ShowToast;
}

export interface UseMultiImageSessionReturn {
  /** One image opens for editing; several (or `combine`) go to the arrange step. */
  handleFilesPick: (files: FileList | File[], options?: { combine?: boolean }) => Promise<void>;
  handleEditLayout: () => Promise<void>;
  /** Props for MultiImageArrangeStep, so the root only has to spread them. */
  arrangeStepProps: ComponentProps<typeof MultiImageArrangeStep>;
}

const useMultiImageSession = ({
  mode,
  setMode,
  workingImage,
  loadImageBlob,
  multiImage,
  resetWorkingEditor,
  composition,
  flushSession,
  setAsideSession,
  hasAnnotations,
  showToast,
}: UseMultiImageSessionParams): UseMultiImageSessionReturn => {
  const {
    items: multiImageItems,
    addFiles: addMultiImageFiles,
    removeItem: removeMultiImageItem,
    reorderItems: reorderMultiImageItems,
    moveItem: moveMultiImageItem,
    clearItems: clearMultiImageItems,
  } = multiImage;
  const [isComposingMultiImage, setIsComposingMultiImage] = useState(false);
  const [multiImageSettings, setMultiImageSettings] = useState<MultiImageCompositionSettings>(
    DEFAULT_MULTI_IMAGE_SETTINGS
  );

  const handleFilesPick = useCallback(
    async (files: FileList | File[], { combine = false }: { combine?: boolean } = {}) => {
      const imageFiles = Array.from(files).filter((file) => file.type.startsWith('image/'));
      if (!imageFiles.length) {
        showToast('Choose image files to continue.', 'warning');
        return;
      }

      if (imageFiles.length === 1 && !combine && !workingImage && mode !== 'arrange') {
        const file = imageFiles[0];
        const didLoad = await loadImageBlob(file, {
          mime: file.type,
          filename: file.name,
          captureScale: 1,
        });
        if (didLoad) {
          setMode('edit');
        } else {
          showToast('Failed to open image.', 'error');
        }
        return;
      }

      if (mode !== 'arrange') {
        resetWorkingEditor();
        setMode('arrange');
      }

      const addedCount = await addMultiImageFiles(imageFiles);
      if (addedCount === 0) {
        showToast('Failed to add images.', 'error');
      } else if (addedCount < imageFiles.length) {
        showToast(
          `Added ${addedCount} image${addedCount === 1 ? '' : 's'}. Some files could not be loaded.`,
          'warning'
        );
      }
    },
    [addMultiImageFiles, loadImageBlob, mode, resetWorkingEditor, setMode, showToast, workingImage]
  );

  const handleStartEditingMultiImage = useCallback(async () => {
    if (!multiImageItems.length) return;
    setIsComposingMultiImage(true);

    try {
      const result = await composeMultiImage({
        items: multiImageItems,
        settings: multiImageSettings,
        mime: 'image/png',
      });

      const didLoad = await loadImageBlob(result.blob, {
        mime: result.blob.type || 'image/png',
        filename: `arranged-${multiImageItems.length}-images.png`,
        width: result.width,
        height: result.height,
        captureScale: 1,
        composition: {
          itemCount: multiImageItems.length,
          layout: multiImageSettings.layout,
          numberingEnabled: multiImageSettings.numberingEnabled,
          renderScale: result.renderScale,
          desiredRenderScale: result.desiredRenderScale,
          maxSafeRenderScale: result.maxSafeRenderScale,
          maxDimensionRenderScale: result.maxDimensionRenderScale,
          wasDownscaledForPixelLimit: result.wasDownscaledForPixelLimit,
          wasDownscaledForDimensionLimit: result.wasDownscaledForDimensionLimit,
          wasDownscaled: result.wasDownscaled,
        },
      });

      if (!didLoad) {
        showToast('Failed to compose images.', 'error');
        return;
      }

      setMode('edit');
      showToast(
        result.wasDownscaled
          ? result.wasDownscaledForPixelLimit && result.wasDownscaledForDimensionLimit
            ? 'Image board was reduced to stay within the 40 MP and browser canvas limits.'
            : result.wasDownscaledForPixelLimit
              ? 'Image board was reduced to stay within the 40 MP memory limit.'
              : 'Image board was reduced to stay within browser canvas limits.'
          : 'Image board ready for annotation at source-aware resolution.',
        result.wasDownscaled ? 'warning' : 'success'
      );
    } catch (error) {
      console.error('Failed to compose image board:', error);
      showToast('Failed to compose image board.', 'error');
    } finally {
      setIsComposingMultiImage(false);
    }
  }, [loadImageBlob, multiImageItems, multiImageSettings, setMode, showToast]);

  // Recomposing drops the annotations, so the open board is set aside with Undo instead of
  // asking first.
  const handleEditLayout = useCallback(async () => {
    if (!multiImageItems.length) {
      return;
    }

    const sessionId = await flushSession().catch(() => null);
    resetWorkingEditor();
    setMode('arrange');
    if (sessionId) {
      setAsideSession({
        id: sessionId,
        message: 'Back to the layout.',
        payloadOverrides: composition ? { composition } : undefined,
        keepInRecents: hasAnnotations,
      });
    }
  }, [
    composition,
    hasAnnotations,
    flushSession,
    multiImageItems.length,
    resetWorkingEditor,
    setAsideSession,
    setMode,
  ]);

  return {
    handleFilesPick,
    handleEditLayout,
    arrangeStepProps: {
      items: multiImageItems,
      settings: multiImageSettings,
      isComposing: isComposingMultiImage,
      onSettingsChange: setMultiImageSettings,
      onAddFiles: (files) => {
        void handleFilesPick(files);
      },
      onRemoveItem: removeMultiImageItem,
      onReorderItems: reorderMultiImageItems,
      onMoveItem: moveMultiImageItem,
      onStartEditing: () => {
        void handleStartEditingMultiImage();
      },
      onCancel: () => {
        clearMultiImageItems();
        setMode('empty');
      },
    },
  };
};

export default useMultiImageSession;
