// Routes stage mouse events either to the colour sampler or to the drawing handlers.
import { useCallback, useEffect, useRef } from 'react';
import type { AnnotationTool } from '@/types/annotation';
import type useDrawingHandlers from './useDrawingHandlers';
import type useImageColorSampler from './useImageColorSampler';

type SamplerApi = ReturnType<typeof useImageColorSampler>;
type DrawingApi = ReturnType<typeof useDrawingHandlers>;
type StageMouseEvent = Parameters<DrawingApi['handleStageMouseDown']>[0];

interface UseCanvasPointerHandlersParams {
  /** The tool presses act on (the chosen tool, or select while the modifier is held). */
  tool: AnnotationTool;
  isSampling: boolean;
  handleSamplerClick: SamplerApi['handleSamplerClick'];
  handleSamplerPointerMove: SamplerApi['handleSamplerPointerMove'];
  handleColorChange: (color: string) => void;
  handleStageMouseDown: DrawingApi['handleStageMouseDown'];
  handleStageMouseMove: DrawingApi['handleStageMouseMove'];
  handleStageMouseUp: DrawingApi['handleStageMouseUp'];
  markTemporarySelectInteractionStart: () => void;
  finishTemporarySelectInteraction: () => void;
}

export interface UseCanvasPointerHandlersReturn {
  handleCanvasMouseDown: (event: StageMouseEvent) => void;
  handleCanvasMouseMove: (event: StageMouseEvent) => void;
  handleCanvasMouseUp: (event: StageMouseEvent) => void;
}

const useCanvasPointerHandlers = ({
  tool,
  isSampling,
  handleSamplerClick,
  handleSamplerPointerMove,
  handleColorChange,
  handleStageMouseDown,
  handleStageMouseMove,
  handleStageMouseUp,
  markTemporarySelectInteractionStart,
  finishTemporarySelectInteraction,
}: UseCanvasPointerHandlersParams): UseCanvasPointerHandlersReturn => {
  /**
   * Set when a sampling press also started a cover. The rest of that gesture goes to the
   * drawing handlers even if this render still sees the sampler as active.
   */
  const samplerPressDrawsRef = useRef(false);

  // A gesture released off the stage never reaches the mouse-up below; the next sampling session
  // starts clean.
  useEffect(() => {
    if (isSampling) samplerPressDrawsRef.current = false;
  }, [isSampling]);

  const handleCanvasMouseDown = useCallback(
    (event: StageMouseEvent) => {
      samplerPressDrawsRef.current = false;
      if (isSampling) {
        const stage = event.target?.getStage?.();
        const pointer = stage?.getPointerPosition();
        const color = stage && pointer ? handleSamplerClick(stage, pointer) : null;
        if (color) {
          handleColorChange(color.hex);
        }
        // The Cover tool opens with the eyedropper on. Its first press picks the colour and
        // starts a cover in it: a drag draws the cover, a plain click only samples (the 1 px
        // cover is discarded as too small on release).
        if (color && tool === 'cover') {
          samplerPressDrawsRef.current = true;
          handleStageMouseDown(event, { fill: color.hex });
        }
        return;
      }
      markTemporarySelectInteractionStart();
      handleStageMouseDown(event);
    },
    [
      tool,
      isSampling,
      handleSamplerClick,
      handleColorChange,
      handleStageMouseDown,
      markTemporarySelectInteractionStart,
    ]
  );

  const handleCanvasMouseMove = useCallback(
    (event: StageMouseEvent) => {
      if (isSampling && !samplerPressDrawsRef.current) {
        const stage = event.target?.getStage?.();
        if (stage) {
          const pointer = stage.getPointerPosition();
          handleSamplerPointerMove(stage, pointer);
        }
        return;
      }
      handleStageMouseMove(event);
    },
    [isSampling, handleSamplerPointerMove, handleStageMouseMove]
  );

  const handleCanvasMouseUp = useCallback(
    (event: StageMouseEvent) => {
      if (samplerPressDrawsRef.current) {
        samplerPressDrawsRef.current = false;
        handleStageMouseUp();
        return;
      }
      if (isSampling) {
        return;
      }
      void event;
      handleStageMouseUp();
      finishTemporarySelectInteraction();
    },
    [isSampling, finishTemporarySelectInteraction, handleStageMouseUp]
  );

  return { handleCanvasMouseDown, handleCanvasMouseMove, handleCanvasMouseUp };
};

export default useCanvasPointerHandlers;
