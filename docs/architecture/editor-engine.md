# Editor Engine

The LaQta editor is a high-performance, canvas-based image editor built with **React-Konva**. It allows users to crop, pad, and annotate screenshots with shapes, text, and drawings.

## Canvas Architecture

The editor is structured around a multi-layered canvas approach in [EditorApp.tsx](../../src/pages/editor/EditorApp.tsx).

### Layers

- **Image Layer**: The base layer containing the captured screenshot.
- **Annotation Layer**: A separate layer for all user-added elements (shapes, arrows, text).
- **Overlay/UI Layer**: Handles selection boxes, transformer handles, and guide lines.

### Components

- **`EditorStage`**: The root `Stage` component from Konva. It handles global events like zoom, pan, and click-to-select.
- **`EditorCanvasShell`**: Provides the structural shell for the canvas, including the background and scrolling behavior.

## File Map

`EditorApp.tsx` is a thin composition root; each feature lives in its own hook or component.

| Area                                     | Files (under `src/pages/editor/`)                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain types (shapes, tools, snapshots)  | `src/types/annotation.ts`; hook prop/return types in `types.ts`                                                                                                                                                                                                                                                                                 |
| Working image + undo-aware image history | `hooks/useWorkingImage.ts`, `hooks/useImageKeyframes.ts` (image per history index, `commitShapesWithImage`), `utils/imageKeyframes.ts`, `hooks/useHistoryActions.ts` (undo/redo flushing a pending nudge)                                                                                                                                       |
| Selection and nudge                      | `hooks/useSelection.ts` (delete/duplicate/reorder, transformer attach), `hooks/useNudge.ts` (arrow-key nudge, delayed commit)                                                                                                                                                                                                                   |
| Crop                                     | `hooks/useCropMode.ts` (`useCropState` + crop interactions, apply/cancel, Enter)                                                                                                                                                                                                                                                                |
| Pointer interactions                     | `hooks/useStageInteractions.ts` composes sampler, `useTemporarySelect`, panning, snapping, text editing, drawing, transforms and `useCanvasPointerHandlers`                                                                                                                                                                                     |
| Multi-image                              | `hooks/useMultiImageSession.ts` (arrange step wiring), `hooks/usePasteImage.ts`                                                                                                                                                                                                                                                                 |
| Resets                                   | `hooks/useEditorReset.ts` (Start over as one undoable step, close image, reset working editor); `hooks/useSetAsideSession.ts` (Close image and Edit layout keep the autosave for an Undo toast instead of asking `confirm()`)                                                                                                                   |
| Shortcuts and modals                     | `hooks/useEditorShortcuts.ts`, `hooks/useEditorModals.ts`, `EditorModals.tsx`                                                                                                                                                                                                                                                                   |
| Geometry/export/view state               | `hooks/useStageGeometry.ts`, `hooks/useStageExport.ts`, `hooks/useCoverToolSampling.ts`, `utils/editorViewState.ts`                                                                                                                                                                                                                             |
| Stage                                    | `EditorStage.tsx` (shell), `stage/shapeRenderers.tsx` (typed shape-type to renderer map), `stage/shapes/*Shape.tsx` (one renderer per shape type), `stage/shapes/SpotlightDimOverlay.tsx`, `stage/CropOverlay.tsx`, `stage/SnapGuideLines.tsx`, `stage/SelectionTransformer.tsx`                                                                |
| Context bar                              | `context-bar/ContextBar.tsx` (docked under the header; shows the controls for the active tool or the selected shape), `context-bar/controls.tsx`, `context-bar/ColorField.tsx`. Styles are per tool: `utils/toolStyles.ts` (defaults, validation, shape ↔ style), stored by `store/editorSettingsStore.ts`, targeted by `hooks/useToolState.ts` |

The popup capture hook `src/pages/popup/hooks/useCaptureActions.ts` composes `src/pages/popup/hooks/capture/create*Actions.ts` (breakpoint, selection, full-page, scroll).

## Coordinate Systems & Transformations

Konva uses a local coordinate system relative to the stage. LaQta manages complex transformations to ensure annotations remain crisp and correctly positioned during:

- **Zooming**: The zoom is either _fit_ or a fixed display scale (CSS px per image px), resolved in `utils/zoomMath.ts`. The readout is relative to 1:1, where one image pixel covers one device pixel, so 100% on a 2x screen is a display scale of 0.5. The top zoom is capped so the stage canvases stay under the browser's side limit and the editor's canvas memory budget (`shared/canvasLimits.ts`); a very long capture may not reach 1:1. The stage sits on whole CSS pixels inside the scroll area so 1:1 stays crisp. Shortcuts: Ctrl/Cmd + `+`/`−`, Ctrl/Cmd + 0 or Shift + 0 for 1:1, Shift + 1 to fit (Ctrl/Cmd + 1 belongs to Chrome's tab switching), Ctrl/Cmd + wheel zooms at the pointer. `hooks/useZoomControls.ts` keeps the anchored image point still after each zoom.
- **Panning**: Implemented via `stage.x()` and `stage.y()`.
- **Cropping & Padding**: These operations mutate the underlying "Frame" state, which recalibrates the base image position and dimensions.

## Tooling & Interaction

The editor supports a variety of interactive tools managed via the [ToolSidebar.tsx](../../src/pages/editor/ToolSidebar.tsx).

- **Shape Drawing**: Arrows, rectangles, circles, and freehand drawing.
- **Text Engine**: Dynamic text nodes that support editing and styling via the [context bar](../../src/pages/editor/context-bar/ContextBar.tsx).
- **Per-tool styles**: Each tool keeps its own colour, opacity, size and variant ([toolStyles.ts](../../src/pages/editor/utils/toolStyles.ts)). A selected shape is edited on its own; **Set as default** copies its look to its tool. The styles are saved in the editor settings record (`laqta-annotator-settings-v1`, field `toolStyles`).
- **Minimap**: Provides a bird's-eye view of the entire canvas ([Minimap.tsx](../../src/pages/editor/Minimap.tsx)), especially useful for large full-page screenshots.

## Performance Optimization

Because screenshots can be extremely large (Full HD, 4K, or multi-segmented), LaQta employs several performance strategies:

- **Throttled Updates**: Canvas rendering is throttled during heavy operations like dragging or resizing.
- **Node Caching**: Complex shape groups are cached into single bitmaps when not actively being edited.
- **Selective Rendering**: Only layers that have changed are re-rendered.

---

[Return to README](README.md)
