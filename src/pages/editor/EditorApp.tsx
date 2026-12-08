// Composition root of the annotation editor: wires the feature hooks together and lays out the screen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import type { ImageSnapshot } from '@/types/annotation';
import EditorHeader from './EditorHeader';
import EditorCanvasShell from './EditorCanvasShell';
import EditorModals from './EditorModals';
import StartScreen from './StartScreen';
import MultiImageArrangeStep from './MultiImageArrangeStep';
import Minimap from './Minimap';
import CanvasViewControls from './CanvasViewControls';
import ContextBar from './context-bar/ContextBar';
import Toast from './Toast';
import ToolSidebar from './ToolSidebar';
import ColorSamplerMagnifier from './ColorSamplerMagnifier';
import useStageGeometry from './hooks/useStageGeometry';
import useDevicePixelRatio from './hooks/useDevicePixelRatio';
import useZoomControls from './hooks/useZoomControls';
import useEditorSettingsStore from './store/editorSettingsStore';
import useAnnotationState from './hooks/useAnnotationState';
import useToolState from './hooks/useToolState';
import useImagePayload from './hooks/useImagePayload';
import useMultiImagePayload from './hooks/useMultiImagePayload';
import useStageInteractions from './hooks/useStageInteractions';
import useEditorSession from './hooks/useEditorSession';
import useStageExport from './hooks/useStageExport';
import useWorkingImage from './hooks/useWorkingImage';
import useImageKeyframes from './hooks/useImageKeyframes';
import useNudge from './hooks/useNudge';
import useHistoryActions from './hooks/useHistoryActions';
import useCropMode, { useCropState } from './hooks/useCropMode';
import useSelection from './hooks/useSelection';
import useEditorReset from './hooks/useEditorReset';
import useMultiImageSession from './hooks/useMultiImageSession';
import usePasteImage from './hooks/usePasteImage';
import useCoverToolSampling from './hooks/useCoverToolSampling';
import useToolVariants from './hooks/useToolVariants';
import useEditorModals from './hooks/useEditorModals';
import useEditorShortcuts from './hooks/useEditorShortcuts';
import useSetAsideSession from './hooks/useSetAsideSession';
import useRecentEdits from './hooks/useRecentEdits';
import useEditorTheme from './hooks/useEditorTheme';
import useExportOptions from './hooks/useExportOptions';
import useExportEstimate from './hooks/useExportEstimate';
import RightPanel, { type RightPanelTab } from './panel/RightPanel';
import ExportPanel from './panel/ExportPanel';
import ExportPreviewOverlay from './panel/ExportPreviewOverlay';
import LayersPanel from './panel/LayersPanel';
import useMultiDrag from './hooks/useMultiDrag';
import useLayerActions from './hooks/useLayerActions';
import { createShapeBoundsGetter } from './stage/measuredBounds';
import { unionBounds } from './utils/shapeBounds';
import { toggleSelection } from './utils/selection';
import type { ExportOptions } from './utils/exportOptions';
import { resolveExportDimensions } from './utils/exportSize';
import { defaultFileBaseName } from './utils/exportFileName';
import { getFrameBaseDensity } from './utils/exportComposer';
import { NO_FRAME_INSETS, getFrameInsets } from './utils/framePreview';
import { formatExportSummary } from './header/headerLabels';
import useSettingsStore from '@/store/settingsStore';
import type { EditorMode } from './types';
import { ZOOM_FIT, getStageOffsets, type StageInsets, type ZoomState } from './utils/zoomMath';
import {
  getMinimapGeometry,
  getScrollForMinimapPoint,
  getStageCursor,
  getStepNumberTarget,
} from './utils/editorViewState';
import { getCaptureDensity } from './utils/resolutionScale';
import {
  areStepsInSequence,
  getFirstStepNumber,
  getNextStepNumber,
  renumberSteps,
  resolveNextStepNumber,
} from './utils/stepNumber';

const EditorApp = () => {
  const initializeSettings = useSettingsStore((state) => state.initializeSettings);
  const keyboardShortcutsEnabled = useSettingsStore(
    (state) => state.settings.enableKeyboardShortcuts
  );
  const { preference: themePreference } = useEditorTheme();
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState<ZoomState>(ZOOM_FIT);
  const devicePixelRatio = useDevicePixelRatio();
  const showMinimap = useEditorSettingsStore((state) => state.view.showMinimap);
  const setShowMinimap = useEditorSettingsStore((state) => state.setShowMinimap);
  const [mode, setMode] = useState<EditorMode>('empty');
  /** A step number typed into the toolbar, used once by the next step placed. */
  const [calloutNumberOverride, setCalloutNumberOverride] = useState<number | null>(null);
  const [editingTextShapeId, setEditingTextShapeId] = useState<string | null>(null);

  useEffect(() => {
    void initializeSettings();
  }, [initializeSettings]);
  const initializeEditorSettings = useEditorSettingsStore((state) => state.initialize);
  useEffect(() => {
    void initializeEditorSettings();
  }, [initializeEditorSettings]);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab | null>(null);

  const {
    shapes,
    setShapes,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    selectedIdsRef,
    selectedShape,
    selectedShapes,
    shapesRef,
    history,
    historyIndex,
    canUndo,
    canRedo,
    resetHistory,
    restoreHistory,
    commitShapes,
    handleUndo,
    handleRedo,
    setShapeById,
    commitShapeById,
  } = useAnnotationState();
  const clearCalloutNumberOverride = useCallback(() => setCalloutNumberOverride(null), []);

  const {
    payload,
    status,
    image: sourceImage,
    sourceUrl,
    previewUrl,
    imageSize: sourceImageSize,
    loadImageBlob,
    clearImagePayload,
    session,
    restoreSessionById,
    openSession,
  } = useImagePayload({ resetHistory, restoreHistory });
  const multiImage = useMultiImagePayload();
  // Output settings: the shared default plus this image's Export panel changes.
  const exportOptionsState = useExportOptions(sourceUrl);
  const { options: exportOptions, isReady: areExportOptionsReady } = exportOptionsState;
  const fileBaseName = useMemo(() => defaultFileBaseName(payload), [payload]);

  const initialSourceSnapshot = useMemo<ImageSnapshot | null>(() => {
    if (!sourceUrl) {
      return null;
    }

    return {
      objectUrl: sourceUrl,
      previewUrl,
      imageSize: sourceImageSize,
      revokeUrls: false,
    };
  }, [previewUrl, sourceImageSize, sourceUrl]);

  const crop = useCropState();
  const working = useWorkingImage();
  const { workingImage, workingImageSize, workingPreviewUrl } = working;
  const { getKeyframes, replaceKeyframes, commitShapesWithImage } = useImageKeyframes({
    working,
    history,
    historyIndex,
    commitShapes,
    sourceImage,
    initialSourceSnapshot,
    setMode,
    setCropDraft: crop.setCropDraft,
    cropInteractionRef: crop.cropInteractionRef,
  });

  // Bounds as the stage draws them (text measured with the canvas), for the marquee, the
  // multi-selection box and align/distribute.
  const getBounds = useMemo(
    () => createShapeBoundsGetter(workingImageSize.width),
    [workingImageSize.width]
  );

  // The panel opens on either tab once an image is being edited.
  const isRightPanelOpen = rightPanelTab !== null && mode === 'edit' && Boolean(workingImage);
  // While the Export tab is open the frame is previewed around the image, so fit makes room.
  const isExportPreviewOpen = isRightPanelOpen && rightPanelTab === 'export';
  const frameDensity = getFrameBaseDensity(payload);
  const frameInsets = isExportPreviewOpen
    ? getFrameInsets(
        workingImageSize.width,
        workingImageSize.height,
        exportOptions.frameExportSettings,
        frameDensity
      )
    : NO_FRAME_INSETS;

  // A restored session may hold a crop; annotations keep sizing from the original width.
  const annotationSourceWidth = payload?.sourceWidth ?? sourceImageSize.width;
  const { viewport, resolutionScale, zoomBounds, displayScale, stageWidth, stageHeight } =
    useStageGeometry({
      containerRef,
      imageSize: workingImageSize,
      zoom,
      devicePixelRatio,
      pixelDensity: getCaptureDensity(payload),
      sourceWidth: annotationSourceWidth,
      fitMargin: {
        width: frameInsets.left + frameInsets.right,
        height: frameInsets.top + frameInsets.bottom,
      },
    });
  // Rounded down: rounding each side up could push a fitted frame a pixel or two past the
  // viewport and bring up a scrollbar. The overlay is placed from its own layout, not from these.
  const stageInsets = useMemo<StageInsets>(
    () => ({
      left: Math.floor(frameInsets.left * displayScale),
      top: Math.floor(frameInsets.top * displayScale),
      right: Math.floor(frameInsets.right * displayScale),
      bottom: Math.floor(frameInsets.bottom * displayScale),
    }),
    [displayScale, frameInsets.bottom, frameInsets.left, frameInsets.right, frameInsets.top]
  );
  const zoomControls = useZoomControls({
    containerRef,
    zoom,
    setZoom,
    displayScale,
    zoomBounds,
    stageWidth,
    stageHeight,
    devicePixelRatio,
    stageInsets,
  });

  const editorSession = useEditorSession({
    session,
    payload,
    hasImage: Boolean(workingImage),
    sourceWidth: annotationSourceWidth,
    history,
    historyIndex,
    getKeyframes,
  });

  const toolState = useToolState({
    selectedShape,
    selectedShapes,
    shapesRef,
    commitShapes,
    commitShapeById,
    setShapeById,
    editingTextShapeId,
    resolutionScale,
  });
  const { tool, setTool, cursor, setCursor } = toolState;
  const toolVariants = useToolVariants({
    tool,
    setTool,
    styleTarget: toolState.styleTarget,
    shapesRef,
    commitShapes,
    resolutionScale,
  });
  const isCropTool = tool === 'crop';

  const { cancelPendingNudgeCommit, flushPendingNudgeCommit, handleNudgeSelected } = useNudge({
    selectedIds,
    isCropTool,
    shapesRef,
    setShapes,
    commitShapesWithImage,
  });

  const interactions = useStageInteractions({
    toolState,
    containerRef,
    stageRef,
    workingImage,
    imageWidth: workingImageSize.width,
    imageHeight: workingImageSize.height,
    displayScale,
    stageWidth,
    stageHeight,
    resolutionScale,
    isCropTool,
    editingTextShapeId,
    editingTextShape: editingTextShapeId
      ? shapes.find((shape) => shape.id === editingTextShapeId)
      : undefined,
    setEditingTextShapeId,
    calloutNumberOverride,
    onCalloutPlaced: clearCalloutNumberOverride,
    setShapes,
    commitShapes,
    setSelectedId,
    selectedIdsRef,
    setSelectedIds,
    getBounds,
    shapesRef,
    setShapeById,
    commitShapeById,
  });
  const {
    effectiveTool,
    isSampling,
    isPanning,
    isDrawing,
    startSampling,
    cancelSampling,
    resetTemporarySelect,
  } = interactions;

  const {
    toast,
    isExporting,
    isExportInProgress,
    handleExport: exportImage,
    copyToClipboard: copyImage,
    showToast,
    dismissToast,
  } = useStageExport({
    stageRef,
    transformerRef,
    setSelectedId,
    image: workingImage,
    imageSize: workingImageSize,
    displayScale,
    payload,
    fileBaseName,
  });

  // A download or copy makes the current state safe to leave without a warning.
  const handleExport = async (options: ExportOptions) => {
    const didExport = await exportImage(options);
    if (didExport) editorSession.markExported();
    return didExport;
  };
  const copyToClipboard = async (options: ExportOptions) => {
    const didCopy = await copyImage(options);
    if (didCopy) editorSession.markExported();
    return didCopy;
  };

  const { handleUndoWithImage, handleRedoWithImage } = useHistoryActions({
    historyIndex,
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    flushPendingNudgeCommit,
  });

  const { setAside: setAsideSession } = useSetAsideSession({
    activeSessionId: session?.id ?? null,
    restoreSessionById,
    showToast,
    dismissToast,
  });

  const cropActions = useCropMode({
    crop,
    working,
    shapesRef,
    commitShapesWithImage,
    tool,
    isCropTool,
    setTool,
    setSelectedId,
    setZoom,
    showToast,
    isPanning,
    displayScale,
  });
  const { cropDraft, cropAspect } = crop;

  const selection = useSelection({
    selectedId,
    selectedIds,
    selectedShape,
    setSelectedId,
    setSelectedIds,
    shapes,
    getBounds,
    shapesRef,
    isCropTool,
    isSampling,
    effectiveTool,
    editingTextShapeId,
    stageRef,
    transformerRef,
    cancelPendingNudgeCommit,
    commitShapesWithImage,
  });
  const { handleDeleteSelected, handleReorderSelected } = selection;

  const multiDrag = useMultiDrag({
    selectedIds,
    shapesRef,
    setShapes,
    commitShapesWithImage,
    cancelPendingNudgeCommit,
    displayScale,
  });

  const layerActions = useLayerActions({
    shapesRef,
    setSelectedIds,
    cancelPendingNudgeCommit,
    commitShapesWithImage,
  });

  // A press on the stage records Shift, so the click that follows adds to the selection.
  const shiftPressRef = useRef(false);
  const selectionBox = useMemo(() => {
    if (selectedShapes.length < 2 || multiDrag.isMultiDragging) return null;
    const bounds = unionBounds(
      selectedShapes.filter((shape) => !shape.hidden).map((shape) => getBounds(shape))
    );
    if (!bounds) return null;
    return {
      x: bounds.x * displayScale,
      y: bounds.y * displayScale,
      width: bounds.width * displayScale,
      height: bounds.height * displayScale,
    };
  }, [displayScale, getBounds, multiDrag.isMultiDragging, selectedShapes]);

  const { canClearAll, handleClearAll, handleCloseImage, resetWorkingEditor } = useEditorReset({
    working,
    crop,
    shapes,
    initialSourceSnapshot,
    replaceKeyframes,
    resetHistory,
    commitShapesWithImage,
    onUndo: handleUndoWithImage,
    clearImagePayload,
    clearMultiImageItems: multiImage.clearItems,
    resetTemporarySelect,
    setEditingTextShapeId,
    setSelectedId,
    setTool,
    setCursor,
    setZoom,
    clearCalloutNumberOverride,
    flushSession: editorSession.flush,
    setAsideSession,
    setMode,
    showToast,
  });

  const { handleFilesPick, handleEditLayout, arrangeStepProps } = useMultiImageSession({
    mode,
    setMode,
    workingImage,
    loadImageBlob,
    multiImage,
    resetWorkingEditor,
    composition: payload?.composition,
    flushSession: editorSession.flush,
    setAsideSession,
    hasAnnotations: shapes.length > 0,
    showToast,
  });

  const { pasteFromClipboard } = usePasteImage({
    mode,
    status,
    workingImage,
    addMultiImageBlob: multiImage.addBlob,
    loadImageBlob,
    showToast,
  });

  const isStartScreen = status === 'empty' && mode === 'empty';
  const recentEdits = useRecentEdits({ enabled: isStartScreen, showToast, dismissToast });
  const handleOpenRecent = async (id: string) => {
    const result = await openSession(id);
    if (result === 'copied') {
      showToast('That edit is open in another tab, so a copy opened here.', 'info');
    } else if (result === 'missing') {
      showToast('Could not open that edit. It may have been removed.', 'error');
      void recentEdits.refresh();
    }
  };

  useCoverToolSampling({
    tool,
    workingImage,
    isSampling,
    startSampling,
    cancelSampling,
    setSelectedId,
  });

  const modals = useEditorModals();
  const { setShowShortcuts } = modals;
  const openExportPanel = useCallback(() => setRightPanelTab('export'), []);
  const canShowLayers = mode === 'edit' && Boolean(workingImage);
  const toggleLayersPanel = useCallback(
    () => setRightPanelTab((current) => (current === 'layers' ? null : 'layers')),
    []
  );
  /** A pick in the Layers panel: switches to the select tool so the selection keeps its handles. */
  const selectFromLayers = (ids: string[], additive: boolean) => {
    if (isCropTool || isSampling) return;
    if (tool !== 'select') setTool('select');
    setSelectedIds((current) => (additive ? toggleSelection(current, ids) : ids));
  };

  useEditorShortcuts({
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
    handleCopy: copyToClipboard,
    openExportPanel,
    handleUndoWithImage,
    handleRedoWithImage,
    selection,
    handleNudgeSelected,
    commitShapesWithImage,
    onToggleBold: () => {
      const target = toolState.styleTarget;
      if (target?.tool !== 'text') return false;
      toolState.changeStyle({ fontWeight: target.style.fontWeight === 'bold' ? 'normal' : 'bold' });
      return true;
    },
    onToggleLayers: canShowLayers ? toggleLayersPanel : undefined,
    onZoom: (action) => {
      if (!workingImage || mode !== 'edit') return;
      if (action === 'in') zoomControls.zoomIn();
      else if (action === 'out') zoomControls.zoomOut();
      else if (action === 'fit') zoomControls.zoomToFit();
      else zoomControls.zoomToActualSize();
    },
  });

  const canCopyOrExport = Boolean(
    workingImage && areExportOptionsReady && !isExportInProgress && !isCropTool
  );
  const captureDensity = getCaptureDensity(payload);
  const exportOutput = resolveExportDimensions(
    workingImageSize.width,
    workingImageSize.height,
    exportOptions.size,
    captureDensity
  );
  const estimatedBytes = useExportEstimate({
    enabled: isExportPreviewOpen,
    image: workingImage,
    imageWidth: workingImageSize.width,
    imageHeight: workingImageSize.height,
    outputWidth: exportOutput.width,
    outputHeight: exportOutput.height,
    format: exportOptions.imageFormat,
    quality: exportOptions.quality,
    frameSettings: exportOptions.frameExportSettings,
    density: frameDensity,
  });
  const frameMetadata = useMemo(
    () => ({ pageTitle: payload?.pageTitle, domain: payload?.domain, url: payload?.url }),
    [payload?.domain, payload?.pageTitle, payload?.url]
  );
  const showsExportPreview =
    isExportPreviewOpen &&
    (exportOptions.frameExportSettings.frameEnabled ||
      exportOptions.frameExportSettings.watermarkEnabled);
  const stepNumberTarget = getStepNumberTarget(effectiveTool, selectedShape);
  const stageCursor = getStageCursor({
    isSampling,
    isPanning,
    isPanDragging: interactions.isPanDragging,
    cursor,
    effectiveTool,
  });
  const stageOffset = getStageOffsets(
    stageWidth,
    stageHeight,
    viewport.width,
    viewport.height,
    stageInsets
  );
  const { minimapScale, minimapWidth, minimapHeight, minimapViewportBox } = getMinimapGeometry(
    stageWidth,
    stageHeight,
    viewport,
    stageOffset
  );
  // Measured on the stage plus any frame-preview insets: the top inset is taller than the
  // bottom one, so the stage alone does not sit symmetrically in the viewport.
  const isCanvasOverflowing =
    viewport.width > 0 &&
    (stageWidth + stageInsets.left + stageInsets.right + (stageOffset.x - stageInsets.left) * 2 >
      viewport.width + 1 ||
      stageHeight + stageInsets.top + stageInsets.bottom + (stageOffset.y - stageInsets.top) * 2 >
        viewport.height + 1);
  const handleMinimapNavigate = (x: number, y: number) => {
    const container = containerRef.current;
    if (!container) return;
    const scroll = getScrollForMinimapPoint({ x, y }, minimapScale, viewport, stageOffset);
    container.scrollLeft = scroll.left;
    container.scrollTop = scroll.top;
  };

  return (
    <div
      className="flex h-screen flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      style={{ fontFamily: 'Poppins, sans-serif' }}
    >
      <Toast toast={toast} />
      <EditorModals modals={modals} />
      <EditorHeader
        filename={payload?.filename}
        source={
          workingImage
            ? {
                width: workingImageSize.width,
                height: workingImageSize.height,
                density: getCaptureDensity(payload),
                domain: payload?.domain,
              }
            : null
        }
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndoWithImage}
        onRedo={handleRedoWithImage}
        showOutputActions={!isStartScreen}
        layers={
          canShowLayers ? { isOpen: rightPanelTab === 'layers', onToggle: toggleLayersPanel } : null
        }
        canCopy={canCopyOrExport}
        onCopy={() => void copyToClipboard(exportOptions)}
        canExport={canCopyOrExport}
        onExport={() => void handleExport(exportOptions)}
        isExportInProgress={isExportInProgress}
        exportSummary={formatExportSummary(exportOptions, workingImage ? exportOutput : undefined)}
        canOpenExportOptions={Boolean(
          workingImage && mode === 'edit' && areExportOptionsReady && !isExportInProgress
        )}
        onOpenExportOptions={openExportPanel}
        onShowShortcuts={() => setShowShortcuts(true)}
        theme={themePreference}
        onThemeChange={(value) => updateSetting('theme', value)}
        canEditLayout={Boolean(
          mode === 'edit' && payload?.composition && multiImage.items.length > 0 && !isCropTool
        )}
        onEditLayout={() => void handleEditLayout()}
        canClearAll={canClearAll && !isCropTool}
        onClearAll={handleClearAll}
        canCloseImage={Boolean(workingImage)}
        onCloseImage={() => void handleCloseImage()}
      />

      {mode === 'arrange' ? (
        <MultiImageArrangeStep {...arrangeStepProps} />
      ) : (
        <>
          {mode === 'edit' && workingImage && (
            <ContextBar
              styleTarget={toolState.styleTarget}
              onChangeStyle={toolState.changeStyle}
              onSetAsDefault={toolState.setSelectedStyleAsDefault}
              isSampling={isSampling}
              onStartSampling={startSampling}
              stepNumber={
                stepNumberTarget?.kind === 'next'
                  ? {
                      kind: 'next',
                      value: resolveNextStepNumber(calloutNumberOverride, shapes),
                      onChange: (value) =>
                        setCalloutNumberOverride(
                          value === getNextStepNumber(shapes) ? null : value
                        ),
                    }
                  : stepNumberTarget?.kind === 'selected'
                    ? {
                        kind: 'selected',
                        value: stepNumberTarget.number,
                        onChange: (value) => {
                          if (selectedShape?.type !== 'callout') return;
                          commitShapeById(selectedShape.id, { number: value });
                        },
                      }
                    : null
              }
              stepRenumber={
                stepNumberTarget && shapes.some((shape) => shape.type === 'callout')
                  ? {
                      firstNumber: getFirstStepNumber(shapes),
                      isInSequence: (start) => areStepsInSequence(shapes, start),
                      onRenumber: (start) => {
                        const current = shapesRef.current;
                        const next = renumberSteps(current, start);
                        if (next !== current) commitShapesWithImage(next);
                      },
                    }
                  : null
              }
              variants={toolVariants.variantControl}
              selection={
                selectedIds.length && !isCropTool
                  ? {
                      count: selectedIds.length,
                      canAlign: selection.canAlign,
                      canDistribute: selection.canDistribute,
                      canGroup: selection.canGroup,
                      canUngroup: selection.canUngroup,
                      onAlign: selection.handleAlignSelected,
                      onDistribute: selection.handleDistributeSelected,
                      onGroup: selection.handleGroupSelected,
                      onUngroup: selection.handleUngroupSelected,
                      onDuplicate: selection.handleDuplicateSelected,
                      onBringForward: () => handleReorderSelected('forward'),
                      onSendBackward: () => handleReorderSelected('backward'),
                      onDelete: handleDeleteSelected,
                    }
                  : null
              }
              crop={
                isCropTool
                  ? {
                      aspect: cropAspect,
                      onAspectChange: cropActions.handleCropAspectChange,
                      canApply: Boolean(cropDraft && workingImage),
                      onApply: () => void cropActions.handleApplyCrop(),
                      onCancel: cropActions.handleCancelCrop,
                    }
                  : null
              }
              onInputEscape={() => setTool('select')}
            />
          )}
          <div className="relative flex min-h-0 flex-1">
            {mode !== 'empty' && (
              <ToolSidebar
                tool={effectiveTool}
                blurStyle={toolState.toolStyles.blur.blurStyle}
                onSelectTool={setTool}
                onSelectVariant={toolVariants.selectVariant}
              />
            )}

            <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              {isStartScreen && (
                <StartScreen
                  onFilesPick={(files, options) => void handleFilesPick(files, options)}
                  onPaste={() => void pasteFromClipboard()}
                  recent={{
                    items: recentEdits.items,
                    isLoading: recentEdits.isLoading,
                    now: recentEdits.now,
                    totalBytes: recentEdits.totalBytes,
                    onOpen: (id) => void handleOpenRecent(id),
                    onRemove: recentEdits.remove,
                    onClearAll: recentEdits.clearAll,
                  }}
                />
              )}

              {status !== 'empty' && mode === 'edit' && (
                <EditorCanvasShell
                  containerRef={containerRef}
                  image={workingImage}
                  imageSize={workingImageSize}
                  stageWidth={stageWidth}
                  stageHeight={stageHeight}
                  viewportWidth={viewport.width}
                  viewportHeight={viewport.height}
                  displayScale={displayScale}
                  stageCursor={stageCursor}
                  stageRef={stageRef}
                  transformerRef={transformerRef}
                  shapes={shapes}
                  selectedIds={selectedIds}
                  marqueeRect={interactions.marqueeRect}
                  selectionBox={selectionBox}
                  editingTextShapeId={editingTextShapeId}
                  selectedShape={selectedShape}
                  tool={effectiveTool}
                  isCropTool={isCropTool}
                  cropDraft={cropDraft}
                  setCursor={setCursor}
                  snapGuides={interactions.snapGuides}
                  onWheelZoom={zoomControls.zoomWithWheel}
                  isExporting={isExporting || isExportInProgress}
                  onStageMouseDown={
                    isCropTool
                      ? cropActions.handleCropMouseDown
                      : (event) => {
                          shiftPressRef.current = event.evt.shiftKey;
                          interactions.handleCanvasMouseDown(event);
                        }
                  }
                  onStageMouseMove={
                    isCropTool
                      ? cropActions.handleCropMouseMove
                      : interactions.handleCanvasMouseMove
                  }
                  onStageMouseUp={
                    isCropTool ? cropActions.handleCropMouseUp : interactions.handleCanvasMouseUp
                  }
                  onSelectShape={(id: string) => {
                    if (isCropTool || isSampling) return;
                    // The click that ends a drawing gesture keeps the new shape selected.
                    if (interactions.isDrawingGestureClick()) return;
                    // A grouped shape brings its group; Shift adds to or takes from the selection.
                    selection.selectFromCanvas(id, shiftPressRef.current);
                  }}
                  onStageDragStart={multiDrag.handleStageDragStart}
                  onStageDragMove={multiDrag.handleStageDragMove}
                  onStageDragEnd={multiDrag.handleStageDragEnd}
                  // While several shapes move together the stage handles the drag: no snapping
                  // to one shape, and no per-shape commit on drop.
                  onShapeDragMove={(node) => {
                    if (!multiDrag.isMultiDragActive()) interactions.applySnapping(node);
                  }}
                  onShapeDragEnd={(event, shape) => {
                    if (!multiDrag.isMultiDragActive()) interactions.handleDragEnd(event, shape);
                  }}
                  onShapeTransformEnd={interactions.handleTransformEnd}
                  onTextDoubleClick={interactions.handleTextDoubleClick}
                  onArrowHandleDragMove={interactions.handleArrowHandleDragMove}
                  onArrowHandleDragEnd={interactions.handleArrowHandleDragEnd}
                  onArrowControlPointDragMove={interactions.handleArrowControlPointDragMove}
                  onArrowControlPointDragEnd={interactions.handleArrowControlPointDragEnd}
                  onPenDragEnd={(event, shape) => {
                    if (!multiDrag.isMultiDragActive()) interactions.handlePenDragEnd(event, shape);
                  }}
                  onMagnifySourceDrag={interactions.handleMagnifySourceDrag}
                  onSpotlightLiveMove={(id: string, x: number, y: number) => {
                    if (!multiDrag.isMultiDragActive()) setShapeById(id, { x, y });
                  }}
                  onPanMouseDown={interactions.handlePanMouseDown}
                  stageInsets={stageInsets}
                  renderOverlay={
                    showsExportPreview
                      ? (stageRect) => (
                          <ExportPreviewOverlay
                            stage={stageRect}
                            imageWidth={workingImageSize.width}
                            imageHeight={workingImageSize.height}
                            displayScale={displayScale}
                            devicePixelRatio={devicePixelRatio}
                            frameSettings={exportOptions.frameExportSettings}
                            density={frameDensity}
                            metadata={frameMetadata}
                            outputWidth={exportOutput.width}
                            outputHeight={exportOutput.height}
                          />
                        )
                      : undefined
                  }
                />
              )}

              {mode === 'edit' && workingImage && stageWidth > 0 && (
                <CanvasViewControls
                  zoom={zoomControls}
                  showMinimap={showMinimap}
                  onToggleMinimap={() => setShowMinimap(!showMinimap)}
                  minimap={
                    showMinimap && isCanvasOverflowing && workingPreviewUrl ? (
                      <Minimap
                        previewUrl={workingPreviewUrl}
                        minimapWidth={minimapWidth}
                        minimapHeight={minimapHeight}
                        minimapViewportBox={minimapViewportBox}
                        onNavigate={handleMinimapNavigate}
                      />
                    ) : null
                  }
                />
              )}

              <ColorSamplerMagnifier preview={interactions.samplerPreview} />

              {isSampling && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 px-4 py-2 bg-slate-900/90 text-white text-sm rounded-full shadow-lg backdrop-blur-sm pointer-events-none">
                  Click the background color you want to cover with
                </div>
              )}

              {showsExportPreview && !isSampling && (
                <div
                  data-testid="export-preview-status"
                  className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-indigo-200 bg-indigo-50/95 px-3 py-1 text-xs font-medium text-indigo-800 shadow-sm dark:border-indigo-500/30 dark:bg-indigo-950/90 dark:text-indigo-200"
                >
                  {exportOptions.frameExportSettings.frameEnabled ? 'Frame' : 'Watermark'} preview ·
                  not part of your edits
                </div>
              )}
            </main>

            {isRightPanelOpen && rightPanelTab && (
              <RightPanel
                activeTab={rightPanelTab}
                onSelectTab={setRightPanelTab}
                onClose={() => setRightPanelTab(null)}
                tabs={[
                  {
                    id: 'layers',
                    label: 'Layers',
                    content: (
                      <LayersPanel
                        shapes={shapes}
                        selectedIds={selectedIds}
                        imageWidth={workingImageSize.width}
                        imageHeight={workingImageSize.height}
                        onSelect={selectFromLayers}
                        onToggleFlag={layerActions.toggleFlag}
                        onRenameShape={layerActions.renameShape}
                        onRenameGroup={layerActions.renameGroup}
                        onMoveLayers={layerActions.moveLayers}
                      />
                    ),
                  },
                  {
                    id: 'export',
                    label: 'Export',
                    content: (
                      <ExportPanel
                        exportOptions={exportOptionsState}
                        imageWidth={workingImageSize.width}
                        imageHeight={workingImageSize.height}
                        density={captureDensity}
                        output={exportOutput}
                        estimatedBytes={estimatedBytes}
                        defaultFileBaseName={fileBaseName}
                        canExport={canCopyOrExport}
                        isExportInProgress={isExportInProgress}
                        onCopy={() => void copyToClipboard(exportOptions)}
                        onExport={() => void handleExport(exportOptions)}
                      />
                    ),
                  },
                ]}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default EditorApp;
