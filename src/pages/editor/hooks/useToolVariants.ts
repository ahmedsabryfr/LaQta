// The variants of the Shape and Redact rail entries: picking one from the rail flyout or the
// context bar switches the tool (and, for Pixelate or Blur, the Blur tool's style), and picking
// one for a selected shape converts that shape in one undo step.
import { useCallback } from 'react';
import type { MutableRefObject } from 'react';
import type { AnnotationShape, AnnotationTool } from '@/types/annotation';
import useEditorSettingsStore from '../store/editorSettingsStore';
import type { StyleTarget } from './useToolState';
import { getActiveVariant, getRailEntry, type ToolVariant } from '../utils/toolCatalog';
import { toStoredSize } from '../utils/resolutionScale';
import {
  convertBoxShape,
  convertRedaction,
  getRedactionVariant,
  type BoxShapeVariant,
  type RedactionVariant,
} from '../utils/shapeVariants';

/** The variant control the context bar shows, or null. */
export interface VariantControl {
  label: string;
  value: string | null;
  options: { id: string; label: string; title?: string }[];
  onChange: (id: string) => void;
}

interface UseToolVariantsParams {
  tool: AnnotationTool;
  setTool: (tool: AnnotationTool) => void;
  styleTarget: StyleTarget | null;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  commitShapes: (shapes: AnnotationShape[]) => void;
  resolutionScale: number;
}

const useToolVariants = ({
  tool,
  setTool,
  styleTarget,
  shapesRef,
  commitShapes,
  resolutionScale,
}: UseToolVariantsParams) => {
  const toolStyles = useEditorSettingsStore((state) => state.toolStyles);
  const updateToolStyle = useEditorSettingsStore((state) => state.updateToolStyle);

  const selectVariant = useCallback(
    (variant: ToolVariant) => {
      if (variant.blurStyle && toolStyles.blur.blurStyle !== variant.blurStyle) {
        updateToolStyle('blur', { blurStyle: variant.blurStyle });
      }
      setTool(variant.tool);
    },
    [setTool, toolStyles.blur.blurStyle, updateToolStyle]
  );

  /** Swaps the selected shape for its converted copy: one commit, same id and stack slot. */
  const replaceShape = (converted: AnnotationShape | null) => {
    if (!converted) return;
    const current = shapesRef.current;
    if (!current.some((shape) => shape.id === converted.id)) return;
    commitShapes(current.map((shape) => (shape.id === converted.id ? converted : shape)));
  };

  let control: VariantControl | null = null;
  if (styleTarget?.kind === 'shape') {
    const { shape } = styleTarget;
    if (shape.type === 'rect' || shape.type === 'circle') {
      control = {
        label: 'Shape',
        value: shape.type,
        options: [
          { id: 'rect', label: 'Rectangle' },
          { id: 'circle', label: 'Ellipse' },
        ],
        onChange: (id) =>
          replaceShape(convertBoxShape(shape, id as BoxShapeVariant, toolStyles.rect.cornerRadius)),
      };
    } else if (shape.type === 'blur' || shape.type === 'cover') {
      control = {
        label: 'Redaction',
        value: getRedactionVariant(shape),
        options: getRailEntry('blur')?.variants?.map(({ id, label }) => ({ id, label })) ?? [],
        onChange: (id) =>
          replaceShape(
            convertRedaction(shape, id as RedactionVariant, {
              coverColor: toolStyles.cover.color,
              coverCornerRadius: toolStyles.cover.cornerRadius,
              blurRadius: toStoredSize(toolStyles.blur.size, resolutionScale),
            })
          ),
      };
    }
  } else if (styleTarget?.kind === 'tool') {
    const entry = getRailEntry(tool);
    if (entry?.variants) {
      const variants = entry.variants;
      control = {
        label: entry.label,
        value: getActiveVariant(entry, tool, toolStyles.blur.blurStyle)?.id ?? null,
        options: variants.map(({ id, label, tool: variantTool }) => ({
          id,
          label,
          title: `${label} (${entry.tools.find((item) => item.id === variantTool)?.shortcut})`,
        })),
        onChange: (id) => {
          const variant = variants.find((item) => item.id === id);
          if (variant) selectVariant(variant);
        },
      };
    }
  }

  return { selectVariant, variantControl: control };
};

export default useToolVariants;
