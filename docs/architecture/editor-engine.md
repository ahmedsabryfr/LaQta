# Editor Engine

The LaQta editor is a high-performance, canvas-based image editor built with **React-Konva**. It allows users to crop and annotate screenshots with shapes, text, and drawings.

## Canvas Architecture

The editor draws on a Konva `Stage` with two layers, built in [EditorStage.tsx](../../apps/extension/src/pages/editor/EditorStage.tsx).

### Layers

- **Image Layer**: The base layer containing the working screenshot. It does not listen for events.
- **Annotation Layer**: One layer for every user-added element. Snapping guides, the crop overlay and the transformer handles also sit on it. Export renders only this layer on top of the image, so it must hold every annotation. It paints in a fixed order: highlights, redactions, the magnifier capture, the spotlight dim, step connectors, then all other annotations (`stage/stageLayers.ts`).
- The marquee and selection box (`SelectionOverlay`) are a direct child of the stage, after both layers.

### Components

- **`EditorStage`**: The root `Stage` component from Konva. It forwards the stage mouse and drag handlers it is given. Zoom lives in `hooks/useZoomControls.ts` and panning in `hooks/usePanning.ts`.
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
- **Panning**: While Space is held, dragging scrolls the container (`scrollLeft` and `scrollTop`, see `hooks/usePanning.ts`); the stage itself is not moved.
- **Cropping**: A crop produces a new image snapshot that is kept per history entry (`hooks/useImageKeyframes.ts`, `utils/imageKeyframes.ts`). Padding is not an editing operation; it belongs to the framed export (`src/types/settings.ts`, `src/ui/components/frame-modal/`).

## Tooling & Interaction

The editor supports a variety of interactive tools managed via the [ToolSidebar.tsx](../../apps/extension/src/pages/editor/ToolSidebar.tsx).

- **Tools**: The catalog is in [toolCatalog.ts](../../apps/extension/src/pages/editor/utils/toolCatalog.ts): select, arrow, rectangle, ellipse, line, text, pen, highlighter, step numbers, spotlight, magnify, redaction (pixelate, blur, or solid), and crop.
- **Layers and selection**: Layer ordering, multi-select, duplication and arrow-key nudging, with undo and redo.
- **Sessions**: The open image and its history are autosaved to IndexedDB (`utils/sessionStore.ts`, `utils/editorSession.ts`) and listed as recent edits on the start screen.
- **Text Engine**: Dynamic text nodes that support editing and styling via the [context bar](../../apps/extension/src/pages/editor/context-bar/ContextBar.tsx).
- **Per-tool styles**: Each tool keeps its own colour, opacity, size and variant ([toolStyles.ts](../../apps/extension/src/pages/editor/utils/toolStyles.ts)). A selected shape is edited on its own; **Set as default** copies its look to its tool. The styles are saved in the editor settings record (`laqta-annotator-settings-v1`, field `toolStyles`).
- **Minimap**: Provides a bird's-eye view of the entire canvas ([Minimap.tsx](../../apps/extension/src/pages/editor/Minimap.tsx)), especially useful for large full-page screenshots.

## Performance Optimization

Because screenshots can be extremely large (Full HD, 4K, or multi-segmented), LaQta employs several performance strategies:

- **Shared overlays**: Highlights and the spotlight dim are each drawn by one overlay (`HighlightOverlay.tsx`, `SpotlightDimOverlay.tsx`) rather than per shape.
- **Fewer hit tests**: The image and locked shapes use `listening={false}`.
- **Frame-aligned pen strokes**: Pen points are applied in `requestAnimationFrame` (`hooks/useDrawingHandlers.ts`).
- **Canvas memory budget**: Zoom is capped by the limits in `src/shared/canvasLimits.ts`.
- **Image keyframes**: Image snapshots are disposed when no history entry references them (`hooks/useImageKeyframes.ts`).

---

[Return to README](README.md)
