// The Cover tool auto-starts the eyedropper; leaving the tool cancels sampling.
import { useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AnnotationTool } from '@/types/annotation';

interface UseCoverToolSamplingParams {
  tool: AnnotationTool;
  workingImage: HTMLImageElement | null;
  isSampling: boolean;
  startSampling: () => void;
  cancelSampling: () => void;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
}

const useCoverToolSampling = ({
  tool,
  workingImage,
  isSampling,
  startSampling,
  cancelSampling,
  setSelectedId,
}: UseCoverToolSamplingParams) => {
  // Auto-enter eyedropper mode when Cover is selected
  useEffect(() => {
    if (tool === 'cover' && workingImage) {
      setSelectedId(null);
      startSampling();
    }
  }, [tool, workingImage, startSampling, setSelectedId]);

  // Cancel sampling when image closes or tool switches away from cover
  useEffect(() => {
    if (tool !== 'cover' && isSampling) {
      cancelSampling();
    }
  }, [tool, isSampling, cancelSampling]);
};

export default useCoverToolSampling;
