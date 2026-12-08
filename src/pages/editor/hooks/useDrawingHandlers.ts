import { useCallback, useEffect, useRef, useState } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import { makeId, toImageCoords } from '../utils/editorMath';
import {
  constrainToSquare,
  ellipseFromDrag,
  isPastDragThreshold,
  isTooSmallToKeep,
  snapToAngle,
  type Point,
} from '../utils/drawGeometry';
import { snapRedactionBox } from '../utils/redaction';
import {
  DEFAULT_MAGNIFY_SOURCE_HALF,
  getSourceFromDrag,
  layoutMagnifier,
} from '../utils/magnifyGeometry';
import { toStoredSize } from '../utils/resolutionScale';
import { BASE_STYLE, isStyledTool } from '../utils/toolStyles';
import { resolveNextStepNumber } from '../utils/stepNumber';
import { smoothStroke, straightenTail } from '../utils/strokeSmoothing';
import { readImageWindow } from '../utils/imagePixels';
import { chooseMarkerTone, fitTextBand, getBandSearchRect } from '../utils/textBand';
import type {
  DrawStart,
  ArrowShape,
  HighlighterBlend,
  HighlighterMode,
  MarkerTone,
  TextShape,
} from '@/types/annotation';
import type { UseDrawingHandlersProps } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyShape = any;

type Rect = { x: number; y: number; width: number; height: number };

/** The working image's size in image pixels. */
const getImageBounds = (image: HTMLImageElement | null) => ({
  width: image?.naturalWidth || image?.width || 0,
  height: image?.naturalHeight || image?.height || 0,
});

const boundsOfPoints = (points: number[], pad: number): Rect => {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (let i = 0; i + 1 < points.length; i += 2) {
    left = Math.min(left, points[i]);
    right = Math.max(right, points[i]);
    top = Math.min(top, points[i + 1]);
    bottom = Math.max(bottom, points[i + 1]);
  }
  return {
    x: left - pad,
    y: top - pad,
    width: right - left + pad * 2,
    height: bottom - top + pad * 2,
  };
};

/**
 * The blend a highlight draws with: the tone picked in the context bar, or on Auto the one that
 * suits the pixels under it (multiply on light pages, lighten on dark UIs).
 */
const resolveBlend = (
  image: HTMLImageElement | null,
  tone: MarkerTone,
  area: Rect
): HighlighterBlend => {
  if (tone === 'light') return 'multiply';
  if (tone === 'dark') return 'lighten';
  const win = readImageWindow(image, area);
  if (!win) return 'multiply';
  return chooseMarkerTone(win, area) === 'dark' ? 'lighten' : 'multiply';
};

/** A shape's fill field for the tool's fill choice (None stores no field). */
const toFill = (fill: 'none' | 'tint' | 'solid') => (fill === 'none' ? undefined : fill);

const useDrawingHandlers = ({
  image,
  tool,
  toolStyles,
  resolutionScale,
  calloutNumberOverride,
  onCalloutPlaced,
  setShapes,
  commitShapes,
  setSelectedId,
  shapesRef,
  displayScale,
  isPanning,
  startInlineTextEdit,
  finishActiveTextEdit,
  onEmptySelectPress,
}: UseDrawingHandlersProps) => {
  const [isDrawing, setIsDrawingState] = useState(false);
  // Refs mirror the gesture so handlers never act on a stale render (mouse-up can arrive before
  // React re-renders after mouse-down).
  const isDrawingRef = useRef(false);
  const drawStartRef = useRef<DrawStart | null>(null);
  /** The press that started the current drag, in stage pixels. */
  const gestureRef = useRef<{ press: Point; moved: boolean; pressedOnShape: boolean } | null>(null);
  /** A plain click started an arrow; the next click places its end. */
  const arrowClickModeRef = useRef(false);
  /** Set when a press created a shape, so the click Konva fires right after does not reselect. */
  const drawGestureClickRef = useRef(false);
  const bufferedStrokeIdRef = useRef<string | null>(null);
  const bufferedStrokePointsRef = useRef<number[]>([]);
  const strokeAnimationFrameRef = useRef<number | null>(null);
  /** While Shift is held mid-stroke: the point the straight segment starts from. */
  const straightAnchorRef = useRef<number | null>(null);
  /** Whether the line being fitted found text (a click on empty page draws nothing). */
  const bandFoundRef = useRef(false);
  /** The last pointer position of the gesture, in image pixels. */
  const lastPointerRef = useRef<Point | null>(null);

  const setDrawing = useCallback((value: boolean) => {
    isDrawingRef.current = value;
    setIsDrawingState(value);
  }, []);

  const resetBufferedStroke = useCallback(() => {
    if (strokeAnimationFrameRef.current !== null) {
      cancelAnimationFrame(strokeAnimationFrameRef.current);
      strokeAnimationFrameRef.current = null;
    }
    bufferedStrokeIdRef.current = null;
    bufferedStrokePointsRef.current = [];
    straightAnchorRef.current = null;
  }, []);

  const endGesture = useCallback(() => {
    drawStartRef.current = null;
    gestureRef.current = null;
    arrowClickModeRef.current = false;
    setDrawing(false);
  }, [setDrawing]);

  /** Drops the shape being drawn (it was never committed) and leaves drawing mode. */
  const cancelDrawing = useCallback(() => {
    const start = drawStartRef.current;
    resetBufferedStroke();
    // A step is committed on the press; only its label drag is cancelled.
    if (start && isDrawingRef.current && start.type !== 'callout') {
      setShapes((prev) => prev.filter((shape) => shape.id !== start.id));
    }
    endGesture();
  }, [endGesture, resetBufferedStroke, setShapes]);

  // Escape cancels whatever is being drawn.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isDrawingRef.current) return;
      event.preventDefault();
      cancelDrawing();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cancelDrawing]);

  // Switching tools cancels an unfinished shape, so the editor is never left mid-draw.
  useEffect(() => {
    if (isDrawingRef.current) cancelDrawing();
  }, [tool, cancelDrawing]);

  const updateShapeById = (
    source: AnyShape[],
    id: string,
    updates: Partial<AnyShape>,
    fallbackShape?: AnyShape
  ): AnyShape[] => {
    let found = false;
    const next = source.map((shape) => {
      if (shape.id !== id) return shape;
      found = true;
      return { ...shape, ...updates };
    });

    if (!found && fallbackShape) {
      return [...source, { ...fallbackShape, ...updates }];
    }

    return next;
  };

  const flushBufferedStroke = (commitFinal = false, finalUpdates: Partial<AnyShape> = {}) => {
    const strokeId = bufferedStrokeIdRef.current;
    if (!strokeId) {
      return false;
    }

    let points = [...bufferedStrokePointsRef.current];

    if (commitFinal) {
      // Hand jitter is smoothed out once the stroke is done; while drawing it follows the hand.
      points = smoothStroke(points, { epsilon: Math.max(0.5, 1 / Math.max(displayScale, 0.0001)) });
      const nextShapes = shapesRef.current.map((shape) =>
        shape.id === strokeId ? { ...shape, ...finalUpdates, points } : shape
      );
      commitShapes(nextShapes);
      resetBufferedStroke();
    } else {
      setShapes((prev) =>
        prev.map((shape) => (shape.id === strokeId ? { ...shape, points } : shape))
      );
    }

    return true;
  };

  const scheduleBufferedStrokeUpdate = () => {
    if (strokeAnimationFrameRef.current !== null) return;
    strokeAnimationFrameRef.current = requestAnimationFrame(() => {
      strokeAnimationFrameRef.current = null;
      flushBufferedStroke(false);
    });
  };

  useEffect(
    () => () => {
      resetBufferedStroke();
    },
    [resetBufferedStroke]
  );

  /**
   * The band a Line or Underline highlight covers for a drag: fitted to the text under it, or,
   * with no text found (or with Shift, which turns fitting off), a plain band along the drag.
   */
  const fitBand = (
    mode: 'line' | 'underline',
    drag: { x0: number; y0: number; x1: number; y1: number },
    fallbackHeight: number,
    plain: boolean
  ) => {
    const options = { scale: resolutionScale, fallbackHeight, mode };
    const win = plain ? null : readImageWindow(image, getBandSearchRect(drag, resolutionScale));
    const fit = fitTextBand(win ?? { data: [], width: 0, height: 0, x: 0, y: 0 }, drag, options);
    bandFoundRef.current = fit.found || plain;
    return { x: fit.x, y: fit.y, width: fit.width, height: fit.height };
  };

  /**
   * `options.fill` starts a cover in that colour: the press that sampled it with the eyedropper
   * also starts drawing, so a drag right after picking the Cover tool is not lost.
   */
  const handleStageMouseDown = (
    event: KonvaEventObject<MouseEvent>,
    options: { fill?: string } = {}
  ) => {
    if (!image || isPanning) return;
    // A press outside an open text editor saves that text first. With the text tool the press
    // only does that: it does not also open a new text box.
    const finishedTextEdit = finishActiveTextEdit?.() ?? false;
    if (finishedTextEdit && tool === 'text') {
      event.evt.preventDefault();
      return;
    }
    if (tool === 'crop') return;
    drawGestureClickRef.current = false;
    const stage = event.target.getStage();
    if (!stage) return;
    const pressedOnShape = event.target !== stage;

    if (tool === 'select') {
      if (!pressedOnShape) {
        if (onEmptySelectPress) onEmptySelectPress(event);
        else setSelectedId(null);
      }
      return;
    }

    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const { x, y } = toImageCoords(pointer, displayScale);

    // Second click of a click-click arrow: place the end point.
    if (arrowClickModeRef.current && drawStartRef.current?.type === 'arrow') {
      const { id, x: startX, y: startY, shape } = drawStartRef.current;
      const end = event.evt.shiftKey ? snapToAngle({ x: startX, y: startY }, { x, y }) : { x, y };
      const nextShapes = updateShapeById(
        shapesRef.current,
        id,
        { points: [startX, startY, end.x, end.y] },
        shape
      );
      const placed = nextShapes.find((item) => item.id === id);
      if (!placed || isTooSmallToKeep(placed, displayScale)) {
        // The second click landed on the first: no arrow.
        cancelDrawing();
        drawGestureClickRef.current = true;
        return;
      }
      commitShapes(nextShapes);
      setSelectedId(id);
      drawGestureClickRef.current = true;
      endGesture();
      return;
    }

    // A previous gesture that never saw its mouse-up is finished before a new one starts.
    if (isDrawingRef.current) {
      handleStageMouseUp();
    }

    // Pressing a draggable node (the selected shape, its handles, transformer anchors) moves
    // or resizes it instead of drawing on top of it.
    if (pressedOnShape && event.target.draggable()) return;

    // When in cover tool, clicking an existing cover shape selects it instead of drawing a new one
    if (tool === 'cover' && !options.fill) {
      const clickedNodeId = event.target?.id?.();
      if (clickedNodeId) {
        const clickedShape = shapesRef.current.find((s) => s.id === clickedNodeId);
        if (clickedShape?.type === 'cover') {
          setSelectedId(clickedNodeId);
          return;
        }
      }
    }

    gestureRef.current = { press: { x: pointer.x, y: pointer.y }, moved: false, pressedOnShape };
    lastPointerRef.current = null;
    const id = makeId();
    drawStartRef.current = { x, y, id, type: tool };
    // Each tool draws with its own defaults.
    const style = isStyledTool(tool) ? toolStyles[tool] : BASE_STYLE;
    const strokeColor = style.color;
    const opacity = style.opacity;
    const storedSize = toStoredSize(style.size, resolutionScale);

    if (tool === 'rect') {
      const rect = {
        id,
        type: 'rect',
        x,
        y,
        width: 1,
        height: 1,
        stroke: strokeColor,
        strokeWidth: storedSize,
        opacity,
        cornerRadius: style.cornerRadius,
        ...(toFill(style.shapeFill) ? { fill: toFill(style.shapeFill) } : {}),
      };
      setShapes((prev) => [...prev, rect]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'circle') {
      const circle = {
        id,
        type: 'circle',
        x,
        y,
        radius: 0,
        radiusY: 0,
        stroke: strokeColor,
        strokeWidth: storedSize,
        opacity,
        ...(toFill(style.shapeFill) ? { fill: toFill(style.shapeFill) } : {}),
      };
      setShapes((prev) => [...prev, circle]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'line') {
      const line = {
        id,
        type: 'line',
        points: [x, y, x, y],
        stroke: strokeColor,
        strokeWidth: storedSize,
        opacity,
      };
      setShapes((prev) => [...prev, line]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'magnify') {
      // The press is a corner of the source square; dragging grows it like a rectangle and the
      // loupe follows beside it. A click makes a loupe of the default size on release.
      const magnify = {
        id,
        type: 'magnify',
        ...layoutMagnifier(
          getSourceFromDrag({ x, y }, { x, y }),
          style.magnifyZoom,
          getImageBounds(image),
          resolutionScale
        ),
        frame: style.magnifyFrame,
        stroke: strokeColor,
        strokeWidth: storedSize,
        connector: style.magnifyConnector,
      };
      setShapes((prev) => [...prev, magnify]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'arrow') {
      // Arrow with optional control point for curves
      const arrow = {
        id,
        type: 'arrow',
        points: [x, y, x + 1, y + 1],
        controlPoint: null, // null = straight line, { x, y } = bezier curve
        stroke: strokeColor,
        strokeWidth: storedSize,
        pointerSize: 18 * resolutionScale,
        arrowStyle: style.arrowStyle,
        halo: style.arrowHalo,
        opacity,
      };
      setShapes((prev) => [...prev, arrow]);
      setSelectedId(id);
      drawStartRef.current = { x, y, id, type: tool, shape: arrow as ArrowShape };
      setDrawing(true);
    } else if (tool === 'text') {
      // Text with auto-width support (Excalidraw-style)
      const scaledFontSize = storedSize;

      const text = {
        id,
        type: 'text' as const,
        x,
        y,
        text: '', // Start with empty text
        fill: strokeColor,
        fontSize: scaledFontSize,
        fontFamily: style.fontFamily,
        opacity,
        rotation: 0,
        style: style.textStyle,
        fontWeight: style.fontWeight,
        align: style.textAlign,
        // Auto-width properties
        autoWidth: true, // Width grows with content
        width: null, // null = auto-width, number = fixed wrap width
        height: null, // Auto-calculated from content
      } as TextShape;

      // Add shape to state
      const nextShapes = [...shapesRef.current, text];
      setShapes(nextShapes);
      setSelectedId(id);
      gestureRef.current = null;

      // Open the inline editor and focus it inside this press. Cancelling the press keeps the
      // browser from moving focus back to the page once the handler returns.
      if (startInlineTextEdit) {
        event.evt.preventDefault();
        startInlineTextEdit({ shape: text, stagePosition: { x: pointer.x, y: pointer.y } });
      }
    } else if (tool === 'pen') {
      bufferedStrokeIdRef.current = id;
      bufferedStrokePointsRef.current = [x, y];
      const pen = {
        id,
        type: 'pen',
        points: [x, y],
        stroke: strokeColor,
        strokeWidth: storedSize,
        opacity,
        lineCap: 'round',
        lineJoin: 'round',
      };
      setShapes((prev) => [...prev, pen]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'highlighter') {
      // Alt-drag draws a free box whatever the mode.
      const mode: HighlighterMode = event.evt.altKey ? 'box' : style.highlighterMode;
      const probe = 40 * resolutionScale;
      const blend = resolveBlend(image, style.markerTone, {
        x: x - probe,
        y: y - probe / 2,
        width: probe * 2,
        height: probe,
      });
      const base = { id, type: 'highlighter', mode, color: strokeColor, blend };
      drawStartRef.current = { x, y, id, type: tool, mode };
      bandFoundRef.current = false;
      if (mode === 'freehand') {
        bufferedStrokeIdRef.current = id;
        bufferedStrokePointsRef.current = [x, y];
        setShapes((prev) => [...prev, { ...base, points: [x, y], strokeWidth: storedSize }]);
      } else if (mode === 'box') {
        setShapes((prev) => [...prev, { ...base, x, y, width: 1, height: 1 }]);
      } else {
        const fit = fitBand(mode, { x0: x, y0: y, x1: x, y1: y }, storedSize, false);
        setShapes((prev) => [...prev, { ...base, ...fit }]);
      }
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'blur') {
      const blur = {
        id,
        type: 'blur',
        ...snapRedactionBox({ x, y, width: 0, height: 0 }),
        blurRadius: storedSize,
        style: style.blurStyle,
        opacity: 1,
      };
      setShapes((prev) => [...prev, blur]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'callout') {
      const callout = {
        id,
        type: 'callout',
        x,
        y,
        number: resolveNextStepNumber(calloutNumberOverride, shapesRef.current),
        fill: strokeColor,
        radius: storedSize,
        opacity,
        stepStyle: style.stepStyle,
      };
      const nextShapes = [...shapesRef.current, callout];
      commitShapes(nextShapes);
      setSelectedId(id);
      drawGestureClickRef.current = true;
      onCalloutPlaced();
      // Dragging away from the new step (or a click with Label on) adds a label on release.
      setDrawing(true);
    } else if (tool === 'cover') {
      const cover = {
        id,
        type: 'cover',
        x,
        y,
        width: 1,
        height: 1,
        fill: options.fill ?? strokeColor,
        opacity: 1,
        cornerRadius: style.cornerRadius,
      };
      setShapes((prev) => [...prev, cover]);
      setSelectedId(id);
      setDrawing(true);
    } else if (tool === 'spotlight') {
      const spotlight = {
        id,
        type: 'spotlight',
        x,
        y,
        width: 1,
        height: 1,
        dimOpacity: style.dimOpacity,
        effect: style.spotlightEffect,
        cornerRadius: style.cornerRadius,
      };
      // Spotlights sit at the bottom of the stack so they never dim existing annotations.
      setShapes((prev) => [spotlight, ...prev]);
      setSelectedId(id);
      setDrawing(true);
    }
  };

  /**
   * Adds the pointer to a freehand stroke. While Shift is held the stroke's tail is one straight
   * segment (snapped to 45 degrees) from where Shift went down; letting go carries on freehand.
   */
  const extendStroke = (point: Point, straight: boolean) => {
    const points = bufferedStrokePointsRef.current;
    if (!straight) {
      straightAnchorRef.current = null;
      points.push(point.x, point.y);
    } else {
      if (straightAnchorRef.current === null) {
        straightAnchorRef.current = Math.max(0, points.length / 2 - 1);
      }
      const anchor = straightAnchorRef.current;
      const from = { x: points[anchor * 2], y: points[anchor * 2 + 1] };
      bufferedStrokePointsRef.current = straightenTail(points, anchor, snapToAngle(from, point));
    }
    scheduleBufferedStrokeUpdate();
  };

  /**
   * Adds a label to a step and opens it for typing: at `at` (where a drag from the step ended),
   * or beside the step. The label is a Label-style text in the step's colour, linked by `stepId`
   * so a connector follows both and deleting the step deletes it. Typing nothing drops it.
   */
  const addStepLabel = (stepId: string, at: Point | null) => {
    const step = shapesRef.current.find((shape) => shape.id === stepId);
    if (!step || step.type !== 'callout' || !startInlineTextEdit) return;
    const textStyle = toolStyles.text;
    const fontSize = toStoredSize(textStyle.size, resolutionScale);
    const lineHeight = fontSize * 1.3;
    const gap = step.radius + fontSize * 0.6;
    const position = at ?? { x: step.x + gap, y: step.y };
    const label = {
      id: makeId(),
      type: 'text',
      x: position.x,
      y: position.y - lineHeight / 2,
      text: '',
      fill: step.fill,
      fontSize,
      fontFamily: textStyle.fontFamily,
      fontWeight: textStyle.fontWeight,
      align: 'left',
      style: 'label',
      opacity: 1,
      rotation: 0,
      autoWidth: true,
      width: null,
      height: null,
      stepId,
    } as TextShape;
    setShapes((prev) => [...prev, label]);
    startInlineTextEdit({
      shape: label,
      stagePosition: { x: label.x * displayScale, y: label.y * displayScale },
    });
  };

  const handleStageMouseMove = (event: KonvaEventObject<MouseEvent>) => {
    if (!isDrawingRef.current || !drawStartRef.current) return;
    const stage = event.target.getStage();
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const gesture = gestureRef.current;
    if (gesture && !gesture.moved && isPastDragThreshold(gesture.press, pointer)) {
      gesture.moved = true;
    }

    const { x: startX, y: startY, id, type } = drawStartRef.current;
    const pointerInImage = toImageCoords(pointer, displayScale);
    lastPointerRef.current = pointerInImage;
    // Shift makes a rectangle square and turns an arrow to the nearest 45 degrees.
    const start = { x: startX, y: startY };
    const constrained = !event.evt.shiftKey
      ? pointerInImage
      : type === 'rect'
        ? constrainToSquare(start, pointerInImage)
        : type === 'arrow' || type === 'line'
          ? snapToAngle(start, pointerInImage)
          : pointerInImage;
    const { x: currentX, y: currentY } = constrained;

    if (type === 'rect' || type === 'cover' || type === 'spotlight') {
      const nextX = Math.min(startX, currentX);
      const nextY = Math.min(startY, currentY);
      const nextWidth = Math.max(1, Math.abs(currentX - startX));
      const nextHeight = Math.max(1, Math.abs(currentY - startY));
      setShapes((prev) =>
        prev.map((shape) =>
          shape.id === id
            ? { ...shape, x: nextX, y: nextY, width: nextWidth, height: nextHeight }
            : shape
        )
      );
    } else if (type === 'circle') {
      // Drawn by its bounding box; Shift makes a circle.
      const ellipse = ellipseFromDrag(start, pointerInImage, event.evt.shiftKey);
      setShapes((prev) =>
        prev.map((shape) =>
          shape.id === id ? { ...shape, radiusY: undefined, ...ellipse } : shape
        )
      );
    } else if (type === 'line') {
      setShapes((prev) =>
        prev.map((shape) =>
          shape.id === id ? { ...shape, points: [startX, startY, currentX, currentY] } : shape
        )
      );
    } else if (type === 'magnify') {
      setShapes((prev) =>
        prev.map((shape) =>
          shape.id === id
            ? {
                ...shape,
                ...layoutMagnifier(
                  getSourceFromDrag(start, pointerInImage),
                  shape.zoom,
                  getImageBounds(image),
                  resolutionScale
                ),
              }
            : shape
        )
      );
    } else if (type === 'arrow') {
      setShapes((prev) =>
        updateShapeById(
          prev,
          id,
          { points: [startX, startY, currentX, currentY] },
          drawStartRef.current?.shape
        )
      );
    } else if (
      type === 'pen' ||
      (type === 'highlighter' && drawStartRef.current.mode === 'freehand')
    ) {
      extendStroke(pointerInImage, event.evt.shiftKey);
    } else if (type === 'highlighter') {
      const mode = drawStartRef.current.mode ?? 'box';
      if (mode === 'line' || mode === 'underline') {
        const band = fitBand(
          mode,
          { x0: startX, y0: startY, x1: pointerInImage.x, y1: startY },
          toStoredSize(toolStyles.highlighter.size, resolutionScale),
          event.evt.shiftKey
        );
        setShapes((prev) => prev.map((shape) => (shape.id === id ? { ...shape, ...band } : shape)));
      } else {
        const nextX = Math.min(startX, currentX);
        const nextY = Math.min(startY, currentY);
        const nextWidth = Math.max(1, Math.abs(currentX - startX));
        const nextHeight = Math.max(1, Math.abs(currentY - startY));
        setShapes((prev) =>
          prev.map((shape) =>
            shape.id === id
              ? { ...shape, x: nextX, y: nextY, width: nextWidth, height: nextHeight }
              : shape
          )
        );
      }
    } else if (type === 'blur') {
      // Redactions are stored in whole image pixels, grown outward from the drag, so the box
      // is exactly the pixels the export changes.
      const box = snapRedactionBox({
        x: Math.min(startX, currentX),
        y: Math.min(startY, currentY),
        width: Math.abs(currentX - startX),
        height: Math.abs(currentY - startY),
      });
      setShapes((prev) => prev.map((shape) => (shape.id === id ? { ...shape, ...box } : shape)));
    }
  };

  function handleStageMouseUp() {
    const start = drawStartRef.current;
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!start || !isDrawingRef.current) {
      if (!arrowClickModeRef.current) drawStartRef.current = null;
      return;
    }

    if (start.type === 'arrow') {
      // Already waiting for the second click, or this mouse-up was handled once already.
      if (arrowClickModeRef.current || !gesture) return;
      if (!gesture.moved) {
        if (gesture.pressedOnShape) {
          // A plain click on a shape selects it rather than starting an arrow there.
          cancelDrawing();
        } else {
          arrowClickModeRef.current = true;
        }
        return;
      }
      const arrow = shapesRef.current.find((item) => item.id === start.id);
      if (!arrow || isTooSmallToKeep(arrow, displayScale)) {
        cancelDrawing();
        return;
      }
      commitShapes(shapesRef.current);
      setSelectedId(start.id);
      drawGestureClickRef.current = true;
      endGesture();
      return;
    }

    if (start.type === 'callout') {
      endGesture();
      const wantsLabel = gesture?.moved || toolStyles.callout.stepLabel;
      if (wantsLabel && gesture)
        addStepLabel(start.id, gesture.moved ? lastPointerRef.current : null);
      return;
    }

    // A Line or Underline click on empty page found no text to fit: nothing to keep.
    if (
      start.type === 'highlighter' &&
      (start.mode === 'line' || start.mode === 'underline') &&
      !bandFoundRef.current
    ) {
      cancelDrawing();
      setSelectedId(null);
      return;
    }

    // A click with the Magnify tool places a loupe of the default size.
    if (start.type === 'magnify' && gesture && !gesture.moved) {
      const half = DEFAULT_MAGNIFY_SOURCE_HALF * resolutionScale;
      setShapes((prev) =>
        prev.map((shape) =>
          shape.id === start.id
            ? {
                ...shape,
                ...layoutMagnifier(
                  { x: start.x, y: start.y, half },
                  shape.zoom,
                  getImageBounds(image),
                  resolutionScale
                ),
              }
            : shape
        )
      );
    }

    // A box or circle smaller than a few screen pixels was a click, not a shape.
    const drawn = shapesRef.current.find((item) => item.id === start.id);
    if (drawn && isTooSmallToKeep(drawn, displayScale)) {
      cancelDrawing();
      setSelectedId(null);
      return;
    }

    if (start.type === 'highlighter') {
      // Auto tone is settled over the finished highlight, not just around the press.
      const isFreehand = start.mode === 'freehand';
      const area = isFreehand
        ? boundsOfPoints(bufferedStrokePointsRef.current, drawn?.strokeWidth ?? 0)
        : drawn;
      const blend = area ? resolveBlend(image, toolStyles.highlighter.markerTone, area) : null;
      if (blend && isFreehand) {
        flushBufferedStroke(true, { blend });
      } else {
        commitShapes(
          blend ? updateShapeById(shapesRef.current, start.id, { blend }) : shapesRef.current
        );
      }
      drawGestureClickRef.current = true;
      endGesture();
      return;
    }
    if (!flushBufferedStroke(true)) {
      commitShapes(shapesRef.current);
    }
    drawGestureClickRef.current = true;
    endGesture();
  }

  // A release outside the stage (over the toolbar, outside the window) still ends the drag.
  // Konva cancels the default of pointerdown, so the browser sends no mouseup: listen for
  // pointerup. Mouse-up handling is idempotent, so the stage's own event firing too is harmless.
  useEffect(() => {
    if (!isDrawing) return;
    const handleWindowPointerUp = () => handleStageMouseUp();
    window.addEventListener('pointerup', handleWindowPointerUp);
    return () => window.removeEventListener('pointerup', handleWindowPointerUp);
  });

  /** True when the click Konva is about to fire belongs to a press that drew a shape. */
  const isDrawingGestureClick = () => drawGestureClickRef.current;

  return {
    isDrawing,
    isDrawingGestureClick,
    handleStageMouseDown,
    handleStageMouseMove,
    handleStageMouseUp,
  };
};

export default useDrawingHandlers;
