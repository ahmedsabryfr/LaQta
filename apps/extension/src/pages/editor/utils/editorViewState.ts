// Pure derivations for the editor chrome: which step number the bar edits, the stage cursor, and minimap geometry.
import type { AnnotationShape, AnnotationTool } from '@/types/annotation';
import { MINIMAP_MAX_HEIGHT, MINIMAP_WIDTH } from '../constants';

/**
 * Which step number the context bar edits: the number the next step gets while the step tool is
 * active, the selected step's own number while selecting one, or none.
 */
export const getStepNumberTarget = (
  effectiveTool: AnnotationTool,
  selectedShape: AnnotationShape | undefined
): { kind: 'next' } | { kind: 'selected'; number: number } | null => {
  if (effectiveTool === 'callout') return { kind: 'next' };
  if (effectiveTool === 'select' && selectedShape?.type === 'callout') {
    return { kind: 'selected', number: selectedShape.number };
  }
  return null;
};

export const getStageCursor = ({
  isSampling,
  isPanning,
  isPanDragging,
  cursor,
  effectiveTool,
}: {
  isSampling: boolean;
  isPanning: boolean;
  isPanDragging: boolean;
  cursor: string;
  effectiveTool: AnnotationTool;
}) =>
  isSampling
    ? 'crosshair'
    : isPanning
      ? isPanDragging
        ? 'grabbing'
        : 'grab'
      : cursor !== 'default'
        ? cursor
        : effectiveTool === 'select'
          ? 'default'
          : 'crosshair';

/**
 * Minimap size and the visible area inside it. The minimap fits a box MINIMAP_WIDTH wide and at
 * most MINIMAP_MAX_HEIGHT tall, so a long full-page capture stays small. `offset` is where the
 * stage starts inside the scroll area.
 */
export const getMinimapGeometry = (
  stageWidth: number,
  stageHeight: number,
  viewport: { scrollLeft: number; scrollTop: number; width: number; height: number },
  offset: { x: number; y: number } = { x: 0, y: 0 }
) => {
  const minimapScale =
    stageWidth > 0 && stageHeight > 0
      ? Math.min(MINIMAP_WIDTH / stageWidth, MINIMAP_MAX_HEIGHT / stageHeight)
      : 1;
  const minimapWidth = stageWidth * minimapScale;
  const minimapHeight = stageHeight * minimapScale;
  const left = (viewport.scrollLeft - offset.x) * minimapScale;
  const top = (viewport.scrollTop - offset.y) * minimapScale;
  const right = left + viewport.width * minimapScale;
  const bottom = top + viewport.height * minimapScale;
  const x = Math.max(0, left);
  const y = Math.max(0, top);
  const minimapViewportBox = {
    x,
    y,
    width: Math.max(0, Math.min(minimapWidth, right) - x),
    height: Math.max(0, Math.min(minimapHeight, bottom) - y),
  };
  return { minimapScale, minimapWidth, minimapHeight, minimapViewportBox };
};

/** The scroll position that centres the view on a minimap point. */
export const getScrollForMinimapPoint = (
  point: { x: number; y: number },
  minimapScale: number,
  viewport: { width: number; height: number },
  offset: { x: number; y: number }
) => ({
  left: Math.max(0, Math.round(point.x / minimapScale + offset.x - viewport.width / 2)),
  top: Math.max(0, Math.round(point.y / minimapScale + offset.y - viewport.height / 2)),
});
