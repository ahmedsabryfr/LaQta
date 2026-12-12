import type Konva from 'konva';
import type { Dispatch, SetStateAction } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import type {
  AnnotationShape,
  ArrowShape,
  HighlighterShape,
  LineShape,
  MagnifyShape,
  PenShape,
  SnapGuide,
} from '@/types/annotation';
import { measureText, MIN_TEXT_WIDTH } from '../utils/textMeasure';
import { isArrowStraight } from '../utils/arrowMath';
import { snapRedactionBox } from '../utils/redaction';
import { MIN_MAGNIFY_RADIUS } from '../utils/magnifyGeometry';

type ShapeUpdate = (id: string, updates: Partial<AnnotationShape>) => void;

interface UseTransformHandlersParams {
  displayScale: number;
  commitShapeById: ShapeUpdate;
  setShapeById: ShapeUpdate;
  setSnapGuides: Dispatch<SetStateAction<SnapGuide[]>>;
}

type NodeEvent = KonvaEventObject<Event>;

const useTransformHandlers = ({
  displayScale,
  commitShapeById,
  setShapeById,
  setSnapGuides,
}: UseTransformHandlersParams) => {
  const handleDragEnd = (event: NodeEvent, shape: AnnotationShape) => {
    const node = event.target;
    setSnapGuides([]);

    if (shape.type === 'arrow') {
      const { x: offsetX, y: offsetY } = node.position();
      const offsetXScaled = offsetX / displayScale;
      const offsetYScaled = offsetY / displayScale;
      const points = shape.points.map(
        (value: number, index: number) => value + (index % 2 === 0 ? offsetXScaled : offsetYScaled)
      );
      node.position({ x: 0, y: 0 });

      // Also move the control point if it exists
      let controlPoint = shape.controlPoint;
      if (controlPoint) {
        controlPoint = {
          x: controlPoint.x + offsetXScaled,
          y: controlPoint.y + offsetYScaled,
        };
      }

      commitShapeById(shape.id, { points, controlPoint });
      return;
    }

    if (shape.type === 'line') {
      const dx = node.x() / displayScale;
      const dy = node.y() / displayScale;
      node.position({ x: 0, y: 0 });
      commitShapeById(shape.id, {
        points: shape.points.map((value, index) => value + (index % 2 === 0 ? dx : dy)),
      });
      return;
    }

    if (shape.type === 'blur') {
      // Whole pixels, like the drawn box; moving never changes its size.
      commitShapeById(shape.id, {
        x: Math.round(node.x() / displayScale),
        y: Math.round(node.y() / displayScale),
      });
      return;
    }

    commitShapeById(shape.id, {
      x: node.x() / displayScale,
      y: node.y() / displayScale,
    });
  };

  // Handle arrow endpoint drag
  const handleArrowHandleDragMove = (
    event: NodeEvent,
    shape: ArrowShape | LineShape,
    pointIndex: number
  ) => {
    const pos = event.target.position();
    const nextPoints = [...shape.points];
    nextPoints[pointIndex] = pos.x / displayScale;
    nextPoints[pointIndex + 1] = pos.y / displayScale;
    setShapeById(shape.id, { points: nextPoints });
  };

  const handleArrowHandleDragEnd = (
    event: NodeEvent,
    shape: ArrowShape | LineShape,
    pointIndex: number
  ) => {
    const pos = event.target.position();
    const nextPoints = [...shape.points];
    nextPoints[pointIndex] = pos.x / displayScale;
    nextPoints[pointIndex + 1] = pos.y / displayScale;
    commitShapeById(shape.id, { points: nextPoints });
  };

  // Handle arrow control point drag (for bezier curves)
  const handleArrowControlPointDragMove = (event: NodeEvent, shape: ArrowShape) => {
    const pos = event.target.position();
    const controlPoint = {
      x: pos.x / displayScale,
      y: pos.y / displayScale,
    };
    setShapeById(shape.id, { controlPoint });
  };

  const handleArrowControlPointDragEnd = (event: NodeEvent, shape: ArrowShape) => {
    const pos = event.target.position();
    const nextControlPoint = {
      x: pos.x / displayScale,
      y: pos.y / displayScale,
    };
    const [x1, y1, x2, y2] = shape.points;
    const shouldResetToAuto = isArrowStraight(
      nextControlPoint.x,
      nextControlPoint.y,
      x1,
      y1,
      x2,
      y2
    );
    commitShapeById(shape.id, {
      controlPoint: shouldResetToAuto ? null : nextControlPoint,
    });
  };

  /** Ends a drag of a point-based stroke (a pen line or a freehand highlight). */
  const handlePenDragEnd = (event: NodeEvent, shape: PenShape | HighlighterShape) => {
    const node = event.target;
    const { x: offsetX, y: offsetY } = node.position();
    const newPoints = (shape.points ?? []).map((v: number, i: number) =>
      i % 2 === 0 ? v + offsetX / displayScale : v + offsetY / displayScale
    );
    node.position({ x: 0, y: 0 });
    commitShapeById(shape.id, { points: newPoints });
  };

  const handleTransformEnd = (event: NodeEvent, shape: AnnotationShape) => {
    const node = event.target;

    if (shape.type === 'rect') {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        width: Math.max(1, (node.width() * scaleX) / displayScale),
        height: Math.max(1, (node.height() * scaleY) / displayScale),
      });
    } else if (shape.type === 'circle') {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      const ellipse = node as Konva.Ellipse;
      const radius = Math.max(1, (ellipse.radiusX() * Math.abs(scaleX)) / displayScale);
      const radiusY = Math.max(1, (ellipse.radiusY() * Math.abs(scaleY)) / displayScale);
      // A circle resizes with a locked ratio and stays a circle (no radiusY field).
      const staysCircle = shape.radiusY === undefined && Math.abs(radius - radiusY) < 0.5;
      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        radius,
        radiusY: staysCircle ? undefined : radiusY,
      });
    } else if (shape.type === 'magnify') {
      // The loupe handle is a square centred on (x, y): resizing changes the radius only, so
      // the zoom and source stay put and the source region follows radius / zoom.
      const scale = Math.max(Math.abs(node.scaleX()), Math.abs(node.scaleY()));
      node.scaleX(1);
      node.scaleY(1);
      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        radius: Math.max(MIN_MAGNIFY_RADIUS, (node.width() * scale) / 2 / displayScale),
      });
    } else if (shape.type === 'text') {
      // Excalidraw-style: resize only changes width, not font size
      const scaleX = node.scaleX();
      node.scaleX(1);
      node.scaleY(1);

      // Calculate new width (only horizontal resize matters)
      const newWidth = Math.max(MIN_TEXT_WIDTH, (node.width() * scaleX) / displayScale);

      // Re-measure text with new width for proper wrapping
      const fontSize = shape.fontSize;
      const fontFamily = shape.fontFamily || 'Poppins';
      const text = shape.text || 'Text';
      const measured = measureText(text, fontSize, fontFamily, newWidth, shape.fontWeight);

      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        width: newWidth,
        height: measured.height,
        rotation: node.rotation(),
        // Mark as no longer auto-width since user manually resized
        autoWidth: false,
      });
    } else if (shape.type === 'highlighter' && shape.mode !== 'freehand') {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        width: Math.max(1, (node.width() * scaleX) / displayScale),
        height: Math.max(1, (node.height() * scaleY) / displayScale),
      });
    } else if (shape.type === 'blur') {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      commitShapeById(
        shape.id,
        snapRedactionBox({
          x: node.x() / displayScale,
          y: node.y() / displayScale,
          width: Math.max(1, (node.width() * scaleX) / displayScale),
          height: Math.max(1, (node.height() * scaleY) / displayScale),
        })
      );
    } else if (shape.type === 'spotlight') {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        width: Math.max(1, (node.width() * scaleX) / displayScale),
        height: Math.max(1, (node.height() * scaleY) / displayScale),
      });
    } else if (shape.type === 'cover') {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      commitShapeById(shape.id, {
        x: node.x() / displayScale,
        y: node.y() / displayScale,
        width: Math.max(1, (node.width() * scaleX) / displayScale),
        height: Math.max(1, (node.height() * scaleY) / displayScale),
      });
    }
  };

  /** Moves a magnifier's source ring: live while dragging, one commit at the end. */
  const handleMagnifySourceDrag = (event: NodeEvent, shape: MagnifyShape, commit: boolean) => {
    const update = {
      sourceX: event.target.x() / displayScale,
      sourceY: event.target.y() / displayScale,
    };
    if (commit) commitShapeById(shape.id, update);
    else setShapeById(shape.id, update);
  };

  return {
    handleDragEnd,
    handleMagnifySourceDrag,
    handleArrowHandleDragMove,
    handleArrowHandleDragEnd,
    handleArrowControlPointDragMove,
    handleArrowControlPointDragEnd,
    handlePenDragEnd,
    handleTransformEnd,
  };
};

export default useTransformHandlers;
