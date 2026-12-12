import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShowToast, ToastNotification, UseExportActionsProps } from '../types';
import { composeFramedExport } from '../utils/exportComposer';
import { planExportRender, renderExportCanvas, resampleCanvas } from '../utils/exportRender';
import { resolveExportDimensions } from '../utils/exportSize';
import { buildDownloadName, extensionForMime } from '../utils/exportFileName';
import { COPY_MIME, imageFormatToMime } from '../utils/clipboardFormat';
import type { ExportOptions } from '../utils/exportOptions';
import { getCaptureDensity } from '../utils/resolutionScale';

/** How long a plain toast stays, and one with an Undo button. */
const TOAST_MS = 2500;
export const UNDO_TOAST_MS = 8000;

const useExportActions = ({
  stageRef,
  image,
  imageSize,
  displayScale,
  payload,
  fileBaseName,
  prepareStageForExport,
}: UseExportActionsProps) => {
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [isExportInProgress, setIsExportInProgress] = useState(false);
  const isExportInProgressRef = useRef(false);
  const didDownscaleRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const toastIdRef = useRef(0);
  const showToast = useCallback<ShowToast>((message, type = 'success', options = {}) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastIdRef.current += 1;
    const id = toastIdRef.current;
    const { action } = options;
    setToast({
      message,
      type,
      id,
      // Taking the action also closes the toast.
      action: action && {
        label: action.label,
        onClick: () => {
          setToast((current) => (current?.id === id ? null : current));
          action.onClick();
        },
      },
    });
    const durationMs = options.durationMs ?? (options.action ? UNDO_TOAST_MS : TOAST_MS);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((current) => (current?.id === id ? null : current));
    }, durationMs);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    setToast(null);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    []
  );

  // The image is copied 1:1 and only the annotation layer is rendered, at image resolution,
  // so an export without edits is pixel-identical to the working image. A smaller size (1× or
  // custom) is resampled from that exact render, so annotations shrink with the image.
  const renderStageCanvas = useCallback(
    (options: ExportOptions) => {
      if (!stageRef.current || !image || !imageSize.width) return null;
      const plan = planExportRender(imageSize.width, imageSize.height, displayScale);
      if (plan.downscaled) didDownscaleRef.current = true;
      const canvas = renderExportCanvas({ stage: stageRef.current, image, plan });
      const target = resolveExportDimensions(
        imageSize.width,
        imageSize.height,
        options.size,
        getCaptureDensity(payload)
      );
      if (target.isOriginal || (target.width >= canvas.width && target.height >= canvas.height)) {
        return canvas;
      }
      try {
        return resampleCanvas(canvas, target.width, target.height);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    },
    [displayScale, image, imageSize.height, imageSize.width, payload, stageRef]
  );

  const renderOutput = useCallback(
    async (requestedMime: string, options: ExportOptions) => {
      didDownscaleRef.current = false;
      await prepareStageForExport?.();
      const stageCanvas = renderStageCanvas(options);
      if (!stageCanvas) return null;
      const frameSettings = options.frameExportSettings;

      const markDownscaled = () => {
        didDownscaleRef.current = true;
      };

      try {
        return await composeFramedExport({
          sourceCanvas: stageCanvas,
          mime: requestedMime,
          frameSettings,
          payload,
          sourceImageWidth: imageSize.width,
          imageQuality: options.quality,
          onDownscale: markDownscaled,
        });
      } catch (error) {
        console.error('Failed to compose export output, falling back to raw image:', error);
        showToast('Export styling failed. Exported raw image.', 'warning');

        return await composeFramedExport({
          sourceCanvas: stageCanvas,
          mime: requestedMime,
          frameSettings: {
            ...frameSettings,
            frameEnabled: false,
            watermarkEnabled: false,
          },
          payload,
          imageQuality: options.quality,
        });
      } finally {
        stageCanvas.width = 0;
        stageCanvas.height = 0;
      }
    },
    [imageSize.width, payload, prepareStageForExport, renderStageCanvas, showToast]
  );

  const beginExport = () => {
    if (isExportInProgressRef.current) return false;
    isExportInProgressRef.current = true;
    setIsExportInProgress(true);
    return true;
  };

  const finishExport = () => {
    isExportInProgressRef.current = false;
    setIsExportInProgress(false);
  };

  const downscaleNote = () =>
    didDownscaleRef.current ? ' Reduced in size to fit browser limits.' : '';

  const handleExport = async (options: ExportOptions) => {
    if (!stageRef.current || !image || !imageSize.width || !beginExport()) return false;
    try {
      const requestedMime = imageFormatToMime(options.imageFormat);
      const output = await renderOutput(requestedMime, options);
      if (!output) return false;

      const mime = output.blob.type || requestedMime;
      const ext = extensionForMime(mime);
      const downloadName = buildDownloadName(options.fileName, fileBaseName, ext);
      const downloadUrl = URL.createObjectURL(output.blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = downloadName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      showToast(
        `Downloaded ${output.width}×${output.height} ${ext.toUpperCase()}.${downscaleNote()}`,
        didDownscaleRef.current ? 'warning' : 'success'
      );
      return true;
    } catch (error) {
      console.error('Failed to save edited image:', error);
      showToast('Failed to save image', 'error');
      return false;
    } finally {
      finishExport();
    }
  };

  const copyToClipboard = async (options: ExportOptions) => {
    if (!stageRef.current || !image || !imageSize.width || !beginExport()) return false;
    try {
      // Chrome's clipboard only takes PNG images.
      const mime = COPY_MIME;
      const output = await renderOutput(mime, options);
      if (!output) return false;
      await navigator.clipboard.write([new ClipboardItem({ [mime]: output.blob })]);
      showToast(
        `Copied ${output.width}×${output.height} ${extensionForMime(mime).toUpperCase()}.${downscaleNote()}`,
        didDownscaleRef.current ? 'warning' : 'success'
      );
      return true;
    } catch (error) {
      console.error('Failed to copy:', error);
      showToast('Failed to copy', 'error');
      return false;
    } finally {
      finishExport();
    }
  };

  return {
    toast,
    isExportInProgress,
    handleExport,
    copyToClipboard,
    showToast,
    dismissToast,
  };
};

export default useExportActions;
