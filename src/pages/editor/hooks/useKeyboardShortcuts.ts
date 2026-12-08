import { useEffect } from 'react';
import type { MutableRefObject } from 'react';
import type { AnnotationShape, AnnotationTool } from '@/types/annotation';
import { getToolForKey } from '../utils/toolCatalog';
import { getZoomShortcut, type ZoomShortcut } from '../utils/zoomMath';

const NUDGE_DELTAS: Record<string, readonly [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** True while keys belong to a field: an input, a textarea, a select or editable content. */
export const isTypingInto = (element: Element | null | undefined) => {
  if (!element) return false;
  const tagName = element.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    (element as HTMLElement).isContentEditable === true
  );
};

interface UseKeyboardShortcutsParams {
  enabled: boolean;
  selectedId: string | null;
  /** True when one or more shapes are selected; defaults to `selectedId !== null`. */
  hasSelection?: boolean;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  onUndo: () => void;
  onRedo: () => void;
  onDeleteSelected: () => void;
  onToggleShortcuts: () => void;
  onSave: () => void;
  onOpenSavingOptions: () => void;
  /** Copies the image; Ctrl/Cmd + C when nothing is selected. */
  onCopy?: () => void;
  canSave: boolean;
  canOpenSavingOptions: boolean;
  isExportInProgress: boolean;
  onSelectTool: (tool: AnnotationTool) => void;
  onEscape: () => void;
  commitShapes: (shapes: AnnotationShape[]) => void;
  onNudgeSelected: (dx: number, dy: number) => void;
  onDuplicateSelected: () => void;
  onReorderSelected: (mode: 'forward' | 'backward' | 'front' | 'back') => void;
  onZoom?: (action: ZoomShortcut) => void;
  /** Ctrl/Cmd + B: toggles bold on the selected text or the text tool. True when it applied. */
  onToggleBold?: () => boolean;
  /** Ctrl/Cmd + A: selects every visible, unlocked shape. */
  onSelectAll?: () => void;
  /** Ctrl/Cmd + G: groups the selection. */
  onGroup?: () => void;
  /** Ctrl/Cmd + Shift + G: ungroups the selection. */
  onUngroup?: () => void;
  /** Ctrl/Cmd + Shift + L: shows or hides the Layers panel. */
  onToggleLayers?: () => void;
}

const useKeyboardShortcuts = ({
  enabled,
  selectedId,
  hasSelection: hasSelectionParam,
  shapesRef,
  onUndo,
  onRedo,
  onDeleteSelected,
  onToggleShortcuts,
  onSave,
  onOpenSavingOptions,
  onCopy,
  canSave,
  canOpenSavingOptions,
  isExportInProgress,
  onSelectTool,
  onEscape,
  commitShapes,
  onNudgeSelected,
  onDuplicateSelected,
  onReorderSelected,
  onZoom,
  onToggleBold,
  onSelectAll,
  onGroup,
  onUngroup,
  onToggleLayers,
}: UseKeyboardShortcutsParams) => {
  const hasSelection = hasSelectionParam ?? selectedId !== null;
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Check focus as well as the target: a key can be dispatched to the body while a field
      // that just received focus (the inline text editor) is the active element.
      // `document` is absent outside a browser (unit tests run in Node), so guard the lookup.
      const activeElement = typeof document === 'undefined' ? null : document.activeElement;
      if (isTypingInto(event.target as Element | null) || isTypingInto(activeElement)) {
        return;
      }

      const isModKey = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      // Escape stays active even when shortcuts are disabled. A dialog that already took it (the
      // frame modal over the saving options) marks it handled, so it does not close a second one.
      if (key === 'escape') {
        if (event.defaultPrevented) return;
        event.preventDefault();
        onEscape();
        return;
      }

      if (!enabled) {
        return;
      }

      const zoomShortcut = onZoom ? getZoomShortcut(event) : null;
      if (zoomShortcut) {
        event.preventDefault();
        onZoom?.(zoomShortcut);
        return;
      }

      // Save and saving options
      if (isModKey && key === 's') {
        event.preventDefault();
        if (isExportInProgress) return;
        if (event.shiftKey && canOpenSavingOptions) {
          onOpenSavingOptions();
        } else if (canSave) {
          onSave();
        }
        return;
      }

      // Copy the image. Left to the browser while a shape is selected or text is highlighted.
      if (isModKey && key === 'c' && !event.shiftKey && !event.altKey && onCopy && !hasSelection) {
        const textSelection =
          typeof window === 'undefined' ? '' : window.getSelection()?.toString();
        if (!textSelection) {
          event.preventDefault();
          if (canSave && !isExportInProgress) onCopy();
          return;
        }
      }

      if (isModKey && key === 'b' && !event.shiftKey && !event.altKey && onToggleBold?.()) {
        event.preventDefault();
        return;
      }

      if (isModKey && key === 'a' && !event.shiftKey && !event.altKey && onSelectAll) {
        event.preventDefault();
        onSelectAll();
        return;
      }

      if (isModKey && key === 'g' && !event.altKey && (onGroup || onUngroup)) {
        event.preventDefault();
        if (event.shiftKey) onUngroup?.();
        else onGroup?.();
        return;
      }

      if (isModKey && event.shiftKey && key === 'l' && !event.altKey && onToggleLayers) {
        event.preventDefault();
        onToggleLayers();
        return;
      }

      // Undo/Redo
      if (isModKey && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          onRedo();
        } else {
          onUndo();
        }
        return;
      }
      if (isModKey && key === 'y') {
        event.preventDefault();
        onRedo();
        return;
      }

      // Duplicate the selection
      if (isModKey && key === 'd' && hasSelection) {
        event.preventDefault();
        onDuplicateSelected();
        return;
      }

      // Z-order for the selection
      if (isModKey && (key === ']' || key === '[') && hasSelection) {
        event.preventDefault();
        const forward = key === ']';
        onReorderSelected(
          event.shiftKey ? (forward ? 'front' : 'back') : forward ? 'forward' : 'backward'
        );
        return;
      }

      // Nudge the selection with arrow keys (Shift = 10px steps)
      const delta = NUDGE_DELTAS[event.key];
      if (hasSelection && delta) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        onNudgeSelected(delta[0] * step, delta[1] * step);
        return;
      }

      // Tool shortcuts
      const toolForKey = getToolForKey(event.key, event);
      if (toolForKey) {
        event.preventDefault();
        onSelectTool(toolForKey);
        return;
      }

      // Show shortcuts modal
      if (key === '?' || (event.shiftKey && key === '/')) {
        event.preventDefault();
        onToggleShortcuts();
        return;
      }

      // Delete the selection
      if (hasSelection && (event.key === 'Delete' || event.key === 'Backspace')) {
        event.preventDefault();
        onDeleteSelected();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    hasSelection,
    onUndo,
    onRedo,
    onDeleteSelected,
    onToggleShortcuts,
    onSave,
    onOpenSavingOptions,
    onCopy,
    canSave,
    canOpenSavingOptions,
    isExportInProgress,
    onSelectTool,
    onEscape,
    shapesRef,
    commitShapes,
    onNudgeSelected,
    onDuplicateSelected,
    onReorderSelected,
    onZoom,
    onToggleBold,
    onSelectAll,
    onGroup,
    onUngroup,
    onToggleLayers,
  ]);
};

export default useKeyboardShortcuts;
