// The active tool and the styles the context bar edits. Each tool keeps its own defaults; a
// selected shape shows and edits its own values and never changes the tool's defaults. Several
// selected shapes share the controls they all have, and one change restyles them all.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { AnnotationShape, AnnotationTool } from '@/types/annotation';
import useEditorSettingsStore from '../store/editorSettingsStore';
import { applyStyleToShapes, getSharedStyle } from '../utils/multiStyle';
import {
  getShapeStyleTool,
  isStyledTool,
  resolveShapeStyle,
  shapeUpdateFromStyle,
  styleFromShape,
  type StyleField,
  type StyledTool,
  type ToolStyle,
} from '../utils/toolStyles';

interface UseToolStateProps {
  selectedShape?: AnnotationShape;
  /** Every selected shape; two or more make a multi target. */
  selectedShapes?: AnnotationShape[];
  shapesRef?: MutableRefObject<AnnotationShape[]>;
  commitShapes?: (shapes: AnnotationShape[]) => void;
  commitShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
  setShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
  /** A text open in the inline editor is restyled without a history entry; its commit records it. */
  editingTextShapeId: string | null;
  resolutionScale?: number;
}

/**
 * What the context bar is styling: the selected shape, several selected shapes (the controls
 * they share, with `mixed` naming those whose values differ), or the active tool's defaults.
 */
export type StyleTarget =
  | { kind: 'shape'; tool: StyledTool; shape: AnnotationShape; style: ToolStyle }
  | {
      kind: 'multi';
      tool: StyledTool;
      shapes: AnnotationShape[];
      style: ToolStyle;
      fields: StyleField[];
      mixed: StyleField[];
    }
  | { kind: 'tool'; tool: StyledTool; style: ToolStyle };

const useToolState = ({
  selectedShape,
  selectedShapes,
  shapesRef,
  commitShapes,
  commitShapeById,
  setShapeById,
  editingTextShapeId,
  resolutionScale = 1,
}: UseToolStateProps) => {
  const [tool, setTool] = useState<AnnotationTool>('select');
  const [cursor, setCursor] = useState('default');
  const toolStyles = useEditorSettingsStore((state) => state.toolStyles);
  const updateToolStyle = useEditorSettingsStore((state) => state.updateToolStyle);

  useEffect(() => {
    setCursor('default');
  }, [tool]);

  const isMulti = (selectedShapes?.length ?? 0) > 1;
  const sharedStyle = useMemo(
    () =>
      isMulti && selectedShapes
        ? getSharedStyle(selectedShapes, toolStyles, resolutionScale)
        : null,
    [isMulti, resolutionScale, selectedShapes, toolStyles]
  );
  const selectedTool = selectedShape ? getShapeStyleTool(selectedShape) : null;

  const styleTarget: StyleTarget | null = isMulti
    ? sharedStyle && selectedShapes
      ? { kind: 'multi', shapes: selectedShapes, ...sharedStyle }
      : null
    : selectedShape && selectedTool
      ? {
          kind: 'shape',
          tool: selectedTool,
          shape: selectedShape,
          style: resolveShapeStyle(selectedShape, toolStyles, resolutionScale),
        }
      : isStyledTool(tool)
        ? { kind: 'tool', tool, style: toolStyles[tool] }
        : null;

  const targetShape = styleTarget?.kind === 'shape' ? styleTarget.shape : null;
  const targetShapes = styleTarget?.kind === 'multi' ? styleTarget.shapes : null;
  const targetTool = styleTarget?.tool ?? null;
  const targetStyle = styleTarget?.style ?? null;

  /** Applies a style change to the selected shape(s), or to the active tool's defaults. */
  const changeStyle = useCallback(
    (patch: Partial<ToolStyle>) => {
      if (!targetTool || !targetStyle) return;
      if (targetShapes) {
        if (!shapesRef || !commitShapes) return;
        const current = shapesRef.current;
        const ids = targetShapes.map((shape) => shape.id);
        const next = applyStyleToShapes(current, ids, patch, toolStyles, resolutionScale);
        if (next !== current) commitShapes(next);
        return;
      }
      if (targetShape) {
        const updates = shapeUpdateFromStyle(targetShape, patch, resolutionScale, targetStyle);
        if (!updates) return;
        if (targetShape.id === editingTextShapeId) setShapeById(targetShape.id, updates);
        else commitShapeById(targetShape.id, updates);
        return;
      }
      updateToolStyle(targetTool, patch);
    },
    [
      commitShapeById,
      commitShapes,
      editingTextShapeId,
      resolutionScale,
      setShapeById,
      shapesRef,
      targetShape,
      targetShapes,
      targetStyle,
      targetTool,
      toolStyles,
      updateToolStyle,
    ]
  );

  /** The eyedropper and colour swatches set the colour of whatever the bar is styling. */
  const handleColorChange = useCallback((color: string) => changeStyle({ color }), [changeStyle]);

  /** Makes the selected shape's look the default for its tool. */
  const setSelectedStyleAsDefault = useCallback(() => {
    if (!targetShape || !targetTool) return;
    updateToolStyle(targetTool, styleFromShape(targetShape, resolutionScale));
  }, [resolutionScale, targetShape, targetTool, updateToolStyle]);

  return {
    tool,
    setTool,
    cursor,
    setCursor,
    toolStyles,
    styleTarget,
    changeStyle,
    handleColorChange,
    setSelectedStyleAsDefault,
  };
};

export default useToolState;
