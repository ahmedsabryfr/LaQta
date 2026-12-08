// Hold Ctrl/Cmd to temporarily switch any drawing tool to select; latches until the interaction ends.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { AnnotationTool } from '@/types/annotation';

const isMacLikePlatform = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }

  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    '';
  return /mac/i.test(platform);
};

interface UseTemporarySelectParams {
  tool: AnnotationTool;
  isCropTool: boolean;
  editingTextShapeId: string | null;
  isSampling: boolean;
  isDrawingRef: MutableRefObject<boolean>;
}

export interface UseTemporarySelectReturn {
  /** The tool to act on: 'select' while the modifier is held, otherwise the chosen tool. */
  effectiveTool: AnnotationTool;
  /** Call on stage mouse-down so the temporary select latches when the modifier is released. */
  markTemporarySelectInteractionStart: () => void;
  finishTemporarySelectInteraction: () => void;
  /** Clears all modifier and latch state (used when the image is closed). */
  resetTemporarySelect: () => void;
}

const useTemporarySelect = ({
  tool,
  isCropTool,
  editingTextShapeId,
  isSampling,
  isDrawingRef,
}: UseTemporarySelectParams): UseTemporarySelectReturn => {
  const isModifierPressedRef = useRef(false);
  const isTemporarySelectActiveRef = useRef(false);
  const isTemporarySelectLatchedRef = useRef(false);
  const isTemporarySelectInteractionRef = useRef(false);
  const [isModifierPressed, setIsModifierPressed] = useState(false);
  const [isTemporarySelectLatched, setIsTemporarySelectLatched] = useState(false);
  const isMacLike = useMemo(() => isMacLikePlatform(), []);

  const canTemporarilySelect =
    tool !== 'select' && !isCropTool && !editingTextShapeId && !isSampling;
  const effectiveTool =
    canTemporarilySelect && (isModifierPressed || isTemporarySelectLatched) ? 'select' : tool;
  const isTemporarySelectActive = effectiveTool === 'select' && tool !== 'select';

  useEffect(() => {
    isModifierPressedRef.current = isModifierPressed;
  }, [isModifierPressed]);

  useEffect(() => {
    isTemporarySelectLatchedRef.current = isTemporarySelectLatched;
  }, [isTemporarySelectLatched]);

  useEffect(() => {
    isTemporarySelectActiveRef.current = isTemporarySelectActive;
  }, [isTemporarySelectActive]);

  useEffect(() => {
    if (canTemporarilySelect) {
      return;
    }

    isTemporarySelectInteractionRef.current = false;
    isTemporarySelectLatchedRef.current = false;
    setIsTemporarySelectLatched(false);
  }, [canTemporarilySelect]);

  useEffect(() => {
    const syncModifierState = (nextValue: boolean) => {
      isModifierPressedRef.current = nextValue;
      setIsModifierPressed(nextValue);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isDrawingRef.current) {
        return;
      }
      syncModifierState(isMacLike ? event.metaKey : event.ctrlKey);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (isDrawingRef.current) {
        return;
      }
      const nextPressed = isMacLike ? event.metaKey : event.ctrlKey;
      if (
        !nextPressed &&
        isTemporarySelectActiveRef.current &&
        isTemporarySelectInteractionRef.current
      ) {
        isTemporarySelectLatchedRef.current = true;
        setIsTemporarySelectLatched(true);
      }
      syncModifierState(nextPressed);
    };

    const handleWindowBlur = () => {
      isTemporarySelectInteractionRef.current = false;
      isTemporarySelectLatchedRef.current = false;
      setIsTemporarySelectLatched(false);
      syncModifierState(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isMacLike, isDrawingRef]);

  const finishTemporarySelectInteraction = useCallback(() => {
    if (!isTemporarySelectInteractionRef.current) {
      return;
    }

    isTemporarySelectInteractionRef.current = false;
    if (isTemporarySelectLatchedRef.current && !isModifierPressedRef.current) {
      isTemporarySelectLatchedRef.current = false;
      setIsTemporarySelectLatched(false);
    }
  }, []);

  useEffect(() => {
    window.addEventListener('mouseup', finishTemporarySelectInteraction);
    return () => window.removeEventListener('mouseup', finishTemporarySelectInteraction);
  }, [finishTemporarySelectInteraction]);

  const markTemporarySelectInteractionStart = useCallback(() => {
    if (isTemporarySelectActiveRef.current) {
      isTemporarySelectInteractionRef.current = true;
    }
  }, []);

  const resetTemporarySelect = useCallback(() => {
    isModifierPressedRef.current = false;
    isTemporarySelectActiveRef.current = false;
    isTemporarySelectLatchedRef.current = false;
    isTemporarySelectInteractionRef.current = false;
    setIsModifierPressed(false);
    setIsTemporarySelectLatched(false);
  }, []);

  return {
    effectiveTool,
    markTemporarySelectInteractionStart,
    finishTemporarySelectInteraction,
    resetTemporarySelect,
  };
};

export default useTemporarySelect;
