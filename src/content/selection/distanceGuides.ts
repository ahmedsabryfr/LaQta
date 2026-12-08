export interface Point {
  x: number;
  y: number;
}

export interface ViewportRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface DistanceGuide {
  orientation: 'horizontal' | 'vertical';
  side: 'top' | 'right' | 'bottom' | 'left';
  source: 'viewport';
  start: Point;
  end: Point;
  labelPoint: Point;
  distance: number;
}

export const calculateViewportGaps = (
  selectionRect: ViewportRect,
  viewportRect: ViewportRect,
  minGap = 10
): DistanceGuide[] => {
  const guides: DistanceGuide[] = [];
  const centerX = selectionRect.left + selectionRect.width / 2;
  const centerY = selectionRect.top + selectionRect.height / 2;

  const topGap = selectionRect.top - viewportRect.top;
  if (topGap >= minGap) {
    guides.push({
      orientation: 'vertical',
      side: 'top',
      source: 'viewport',
      distance: Math.round(topGap),
      start: { x: centerX, y: viewportRect.top },
      end: { x: centerX, y: selectionRect.top },
      labelPoint: { x: centerX, y: viewportRect.top + topGap / 2 },
    });
  }

  const bottomGap = viewportRect.bottom - selectionRect.bottom;
  if (bottomGap >= minGap) {
    guides.push({
      orientation: 'vertical',
      side: 'bottom',
      source: 'viewport',
      distance: Math.round(bottomGap),
      start: { x: centerX, y: selectionRect.bottom },
      end: { x: centerX, y: viewportRect.bottom },
      labelPoint: { x: centerX, y: selectionRect.bottom + bottomGap / 2 },
    });
  }

  const leftGap = selectionRect.left - viewportRect.left;
  if (leftGap >= minGap) {
    guides.push({
      orientation: 'horizontal',
      side: 'left',
      source: 'viewport',
      distance: Math.round(leftGap),
      start: { x: viewportRect.left, y: centerY },
      end: { x: selectionRect.left, y: centerY },
      labelPoint: { x: viewportRect.left + leftGap / 2, y: centerY },
    });
  }

  const rightGap = viewportRect.right - selectionRect.right;
  if (rightGap >= minGap) {
    guides.push({
      orientation: 'horizontal',
      side: 'right',
      source: 'viewport',
      distance: Math.round(rightGap),
      start: { x: selectionRect.right, y: centerY },
      end: { x: viewportRect.right, y: centerY },
      labelPoint: { x: selectionRect.right + rightGap / 2, y: centerY },
    });
  }

  return guides;
};
