// Export/copy actions plus the stage preparation (deselect, hide transformer) that runs before capture.
import { useCallback, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type Konva from 'konva';
import type { ImagePayload, ImageSize } from '@/types/annotation';
import useExportActions from './useExportActions';

interface UseStageExportParams {
  stageRef: MutableRefObject<Konva.Stage | null>;
  transformerRef: MutableRefObject<Konva.Transformer | null>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  image: HTMLImageElement | null;
  imageSize: ImageSize;
  displayScale: number;
  payload: ImagePayload | null;
  fileBaseName: string;
}

const useStageExport = ({
  stageRef,
  transformerRef,
  setSelectedId,
  image,
  imageSize,
  displayScale,
  payload,
  fileBaseName,
}: UseStageExportParams) => {
  const [isExporting, setIsExporting] = useState(false);

  const prepareStageForExport = useCallback(async () => {
    setIsExporting(true);
    setSelectedId(null);

    const transformer = transformerRef.current;
    transformer?.nodes([]);
    transformer?.getLayer()?.batchDraw();
    stageRef.current?.batchDraw();

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    setIsExporting(false);
  }, [setSelectedId, stageRef, transformerRef]);

  const exportActions = useExportActions({
    stageRef,
    image,
    imageSize,
    displayScale,
    payload,
    fileBaseName,
    prepareStageForExport,
  });

  return { ...exportActions, isExporting };
};

export default useStageExport;
