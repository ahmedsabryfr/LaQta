// Wires keyboard shortcuts to editor actions and defines what Escape dismisses, in priority order.
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AnnotationShape, AnnotationTool, ImageSnapshot } from '@/types/annotation';
import type { ExportOptions } from '../utils/exportOptions';
import type { ZoomShortcut } from '../utils/zoomMath';
import type { CropState } from './useCropMode';
import type { UseEditorModalsReturn } from './useEditorModals';
import type { UseSelectionReturn } from './useSelection';
import useKeyboardShortcuts from './useKeyboardShortcuts';

interface UseEditorShortcutsParams {
  keyboardShortcutsEnabled: boolean;
  modals: UseEditorModalsReturn;
  crop: CropState;
  tool: AnnotationTool;
  setTool: (tool: AnnotationTool) => void;
  isCropTool: boolean;
  isSampling: boolean;
  cancelSampling: () => void;
  isDrawing: boolean;
  selectedId: string | null;
  selectedIds: string[];
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  workingImage: HTMLImageElement | null;
  exportOptions: ExportOptions;
  areExportOptionsReady: boolean;
  isExportInProgress: boolean;
  handleExport: (options: ExportOptions) => Promise<boolean>;
  handleCopy: (options: ExportOptions) => Promise<boolean>;
  /** Opens the right panel's Export tab (Ctrl/Cmd+Shift+S). */
  openExportPanel: () => void;
  handleUndoWithImage: () => void;
  handleRedoWithImage: () => void;
  selection: UseSelectionReturn;
  handleNudgeSelected: (dx: number, dy: number) => void;
  commitShapesWithImage: (
    nextShapes: AnnotationShape[],
    snapshotOverride?: ImageSnapshot,
    isCropSnapshot?: boolean
  ) => void;
  onZoom: (action: ZoomShortcut) => void;
  onToggleBold?: () => boolean;
  /** Shows or hides the Layers panel (Ctrl/Cmd+Shift+L). */
  onToggleLayers?: () => void;
}

const useEditorShortcuts = ({
  keyboardShortcutsEnabled,
  modals,
  crop,
  tool,
  setTool,
  isCropTool,
  isSampling,
  cancelSampling,
  isDrawing,
  selectedId,
  selectedIds,
  setSelectedId,
  shapesRef,
  workingImage,
  exportOptions,
  areExportOptionsReady,
  isExportInProgress,
  handleExport,
  handleCopy,
  openExportPanel,
  handleUndoWithImage,
  handleRedoWithImage,
  selection,
  handleNudgeSelected,
  commitShapesWithImage,
  onZoom,
  onToggleBold,
  onToggleLayers,
}: UseEditorShortcutsParams) => {
  const { showShortcuts, setShowShortcuts, anyModalOpen } = modals;
  const { cropDraft, setCropDraft, cropInteractionRef } = crop;

  const handleEscape = () => {
    if (isSampling) {
      cancelSampling();
      return;
    }
    if (showShortcuts) {
      setShowShortcuts(false);
      return;
    }
    if (isCropTool) {
      if (cropDraft) {
        setCropDraft(null);
        cropInteractionRef.current = null;
        return;
      }
      setTool('select');
      return;
    }
    if (isDrawing) {
      return;
    }
    if (tool !== 'select') {
      setTool('select');
    }
    if (selectedIds.length) {
      setSelectedId(null);
    }
  };

  useKeyboardShortcuts({
    enabled: keyboardShortcutsEnabled && !anyModalOpen,
    selectedId,
    hasSelection: selectedIds.length > 0,
    shapesRef,
    onUndo: handleUndoWithImage,
    onRedo: handleRedoWithImage,
    onDeleteSelected: selection.handleDeleteSelected,
    onToggleShortcuts: () => setShowShortcuts((prev) => !prev),
    onSave: () => void handleExport(exportOptions),
    onOpenSavingOptions: openExportPanel,
    onCopy: () => {
      if (!isCropTool) void handleCopy(exportOptions);
    },
    canSave: Boolean(workingImage && areExportOptionsReady && !showShortcuts),
    canOpenSavingOptions: Boolean(workingImage && areExportOptionsReady && !showShortcuts),
    isExportInProgress,
    onSelectTool: setTool,
    onEscape: handleEscape,
    commitShapes: commitShapesWithImage,
    onNudgeSelected: handleNudgeSelected,
    onDuplicateSelected: selection.handleDuplicateSelected,
    onReorderSelected: selection.handleReorderSelected,
    onZoom,
    onToggleBold,
    onSelectAll: workingImage && !isCropTool ? selection.handleSelectAll : undefined,
    onGroup: workingImage ? selection.handleGroupSelected : undefined,
    onUngroup: workingImage ? selection.handleUngroupSelected : undefined,
    onToggleLayers,
  });
};

export default useEditorShortcuts;
