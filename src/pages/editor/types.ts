// Prop and return types for the editor hooks. Domain types (shapes, tools, snapshots) live in @/types/annotation.

import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { MutableRefObject, RefObject } from 'react';
import type { ExportOptions } from './utils/exportOptions';
import type {
  AnnotationShape,
  AnnotationTool,
  ImagePayload,
  ImageSize,
  SnapGuide,
  TextShape,
} from '@/types/annotation';
import type { ToolStyles } from './utils/toolStyles';

// Top-level editor screen: nothing loaded, arranging multiple images, or editing one
export type EditorMode = 'empty' | 'arrange' | 'edit';

// Toast notification
export interface ToastNotification {
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  action?: ToastAction;
  /** Changes on every toast, so the same message shown twice still restarts. */
  id: number;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** A button in the toast, such as Undo. */
  action?: ToastAction;
  /** How long the toast stays, in ms. */
  durationMs?: number;
}

export type ShowToast = (
  message: string,
  type?: ToastNotification['type'],
  options?: ToastOptions
) => void;

// Snap match for internal calculations
export interface SnapMatch {
  position: number;
  offset: number;
}

// Pan start position
export interface PanStart {
  x: number;
  y: number;
  scrollLeft: number;
  scrollTop: number;
}

// Text editing parameters
export interface TextEditParams {
  shape: TextShape;
  /** The text origin in stage pixels. */
  stagePosition: { x: number; y: number };
}

// Hook return types
export interface UseAnnotationStateReturn {
  shapes: AnnotationShape[];
  setShapes: React.Dispatch<React.SetStateAction<AnnotationShape[]>>;
  selectedId: string | null;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  selectedIdsRef: RefObject<string[]>;
  selectedShape: AnnotationShape | undefined;
  /** The selected shapes in stacking order. */
  selectedShapes: AnnotationShape[];
  shapesRef: RefObject<AnnotationShape[]>;
  history: AnnotationShape[][];
  historyIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  resetHistory: (nextShapes?: AnnotationShape[]) => void;
  commitShapes: (nextShapes: AnnotationShape[]) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  setShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
  commitShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
}

export interface UseImagePayloadReturn {
  payload: ImagePayload | null;
  status: 'loading' | 'ready' | 'empty';
  image: HTMLImageElement | null;
  sourceUrl: string | null;
  previewUrl: string | null;
  imageSize: ImageSize;
  loadImageBlob: (
    blob: Blob,
    payloadOverrides?: Partial<ImagePayload>,
    options?: LoadImageSessionOptions
  ) => Promise<boolean>;
  clearImagePayload: () => void;
  session: EditorSessionInfo | null;
  /**
   * Reopens a saved session by id; false when it is gone. `payloadOverrides` puts back details
   * a stored session drops, such as the multi-image layout.
   */
  restoreSessionById: (id: string, payloadOverrides?: Partial<ImagePayload>) => Promise<boolean>;
  /** Reopens a recent edit; a copy when another tab has it open. */
  openSession: (id: string) => Promise<OpenSessionResult>;
}

/** How a saved session came back: as itself, as a copy (open in another tab), or not at all. */
export type OpenSessionResult = 'opened' | 'copied' | 'missing';

export interface UseExportActionsReturn {
  toast: ToastNotification | null;
  isExportInProgress: boolean;
  handleExport: (options: ExportOptions) => Promise<boolean>;
  copyToClipboard: (options: ExportOptions) => Promise<boolean>;
  showToast: ShowToast;
  dismissToast: () => void;
}

export interface UsePanningReturn {
  isPanning: boolean;
  isPanDragging: boolean;
  handlePanMouseDown: (event: React.MouseEvent) => void;
}

export interface UseSnappingGuidesReturn {
  snapGuides: SnapGuide[];
  setSnapGuides: React.Dispatch<React.SetStateAction<SnapGuide[]>>;
  applySnapping: (node: Konva.Node) => void;
}

// Props interfaces for hooks

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyShape = any;

export interface UseDrawingHandlersProps {
  image: HTMLImageElement | null;
  tool: AnnotationTool;
  /** Each tool's defaults for what it draws next. */
  toolStyles: ToolStyles;
  resolutionScale: number;
  /** A step number typed into the toolbar for the next step; null derives it from the shapes. */
  calloutNumberOverride: number | null;
  onCalloutPlaced: () => void;
  setShapes: React.Dispatch<React.SetStateAction<AnyShape[]>>;
  commitShapes: (shapes: AnyShape[]) => void;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  shapesRef: RefObject<AnyShape[]>;
  displayScale: number;
  isPanning: boolean;
  startInlineTextEdit?: (params: TextEditParams) => void;
  /** Finishes (commits) an open inline text edit; true when there was one. */
  finishActiveTextEdit?: () => boolean;
  /** A select-tool press on empty canvas (starts the marquee); clears the selection when unset. */
  onEmptySelectPress?: (event: KonvaEventObject<MouseEvent>) => void;
}

export interface UseImagePayloadProps {
  resetHistory: (shapes?: AnnotationShape[]) => void;
  restoreHistory: (history: AnnotationShape[][], historyIndex: number) => void;
}

/** The autosave session the open image belongs to. */
export interface EditorSessionInfo {
  id: string;
  /** Set when the session was restored from storage rather than opened fresh. */
  restored: boolean;
  /** When the session was first saved; kept across restores. */
  createdAt: number;
  /** A restored session whose latest state was never downloaded or copied. */
  hasUnexportedChanges: boolean;
}

export interface LoadImageSessionOptions {
  /** Restores this saved session instead of starting a new one. */
  restore?: {
    id: string;
    createdAt: number;
    history: AnnotationShape[][];
    historyIndex: number;
    hasUnexportedChanges: boolean;
    /** Open it under a new id, leaving the saved one to the tab that has it open. */
    asCopy?: boolean;
  };
}

export interface UseExportActionsProps {
  stageRef: RefObject<Konva.Stage | null>;
  /** The working image (after crop), copied 1:1 into the export. */
  image: HTMLImageElement | null;
  imageSize: ImageSize;
  /** Stage pixels per image pixel. */
  displayScale: number;
  payload: ImagePayload | null;
  /** Download name, without extension, used when the Export panel's name is left empty. */
  fileBaseName: string;
  prepareStageForExport?: () => Promise<void> | void;
}

export interface UsePanningProps {
  containerRef: RefObject<HTMLDivElement | null>;
}

export interface UseSnappingGuidesProps {
  stageRef: RefObject<Konva.Stage | null>;
  stageWidth: number;
  stageHeight: number;
}

export interface UseTextEditingProps {
  stageRef: RefObject<Konva.Stage | null>;
  shapesRef: MutableRefObject<AnnotationShape[]>;
  setShapes: (update: React.SetStateAction<AnnotationShape[]>) => void;
  commitShapes: (shapes: AnnotationShape[]) => void;
  commitShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
  setShapeById: (id: string, updates: Partial<AnnotationShape>) => void;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  displayScale: number;
  /** Image width in image pixels; auto-width text wraps at the image's right edge. */
  imageWidth: number;
  /** The shape being edited, so a style change made while typing restyles the editor. */
  editingShape?: AnnotationShape;
  setEditingTextShapeId: React.Dispatch<React.SetStateAction<string | null>>;
}
