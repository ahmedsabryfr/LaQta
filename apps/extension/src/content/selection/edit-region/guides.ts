// Draws distance guides, crosshair and centre dot for the region editor.

import { calculateViewportGaps, type DistanceGuide, type ViewportRect } from '../distanceGuides';
import {
  CROSSHAIR_EXTENSION,
  VIEWPORT_GUIDE_MIN_GAP,
  clamp,
  estimateLabelWidth,
  intersectsRect,
  type ViewportBox,
} from './geometry';

export const drawGuides = (
  guidesLayer: HTMLDivElement,
  selectionViewportRect: ViewportRect,
  uiBounds: ViewportBox[]
): void => {
  const viewportRect: ViewportRect = {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
    width: window.innerWidth,
    height: window.innerHeight,
  };

  const guides: DistanceGuide[] = [
    ...calculateViewportGaps(selectionViewportRect, viewportRect, VIEWPORT_GUIDE_MIN_GAP),
  ];

  for (const guide of guides) {
    const line = document.createElement('div');
    const label = document.createElement('div');
    const labelText = `${guide.distance}px`;

    Object.assign(line.style, {
      position: 'fixed',
      background: 'rgba(99, 102, 241, 0.8)',
      pointerEvents: 'none',
    });

    line.style.opacity = '0.8';

    if (guide.orientation === 'horizontal') {
      const left = Math.min(guide.start.x, guide.end.x);
      const width = Math.abs(guide.end.x - guide.start.x);
      Object.assign(line.style, {
        left: `${Math.round(left)}px`,
        top: `${Math.round(guide.start.y)}px`,
        width: `${Math.round(width)}px`,
        height: '1.5px',
      });
    } else {
      const top = Math.min(guide.start.y, guide.end.y);
      const height = Math.abs(guide.end.y - guide.start.y);
      Object.assign(line.style, {
        left: `${Math.round(guide.start.x)}px`,
        top: `${Math.round(top)}px`,
        width: '1.5px',
        height: `${Math.round(height)}px`,
      });
    }

    Object.assign(label.style, {
      position: 'fixed',
      padding: '3px 8px',
      borderRadius: '9999px',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: '11px',
      fontWeight: '600',
      lineHeight: '1',
      color: '#4338ca',
      background: 'rgba(238, 242, 255, 0.96)',
      border: '1px solid rgba(99, 102, 241, 0.24)',
      boxShadow: '0 6px 18px rgba(15, 23, 42, 0.12)',
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
    });
    label.textContent = labelText;

    const labelWidth = estimateLabelWidth(labelText);
    const labelHeight = 24;
    let labelLeft =
      guide.orientation === 'horizontal'
        ? guide.labelPoint.x - labelWidth / 2
        : guide.side === 'left'
          ? guide.labelPoint.x - labelWidth - 10
          : guide.labelPoint.x + 10;
    let labelTop =
      guide.orientation === 'horizontal'
        ? guide.labelPoint.y - labelHeight - 8
        : guide.labelPoint.y - labelHeight / 2;

    labelLeft = clamp(labelLeft, 8, window.innerWidth - labelWidth - 8);
    labelTop = clamp(labelTop, 8, window.innerHeight - labelHeight - 8);

    let labelRect = { left: labelLeft, top: labelTop, width: labelWidth, height: labelHeight };
    for (const bounds of uiBounds) {
      if (!intersectsRect(labelRect, bounds)) continue;

      if (guide.orientation === 'horizontal') {
        const nextTop =
          bounds.top - labelHeight - 10 >= 8
            ? bounds.top - labelHeight - 10
            : bounds.top + bounds.height + 10;
        labelTop = clamp(nextTop, 8, window.innerHeight - labelHeight - 8);
      } else {
        const nextLeft =
          bounds.left - labelWidth - 10 >= 8
            ? bounds.left - labelWidth - 10
            : bounds.left + bounds.width + 10;
        labelLeft = clamp(nextLeft, 8, window.innerWidth - labelWidth - 8);
      }

      labelRect = { left: labelLeft, top: labelTop, width: labelWidth, height: labelHeight };
    }

    label.style.left = `${Math.round(labelLeft)}px`;
    label.style.top = `${Math.round(labelTop)}px`;

    guidesLayer.append(line, label);
  }

  const centerX = selectionViewportRect.left + selectionViewportRect.width / 2;
  const centerY = selectionViewportRect.top + selectionViewportRect.height / 2;

  const verticalCrosshair = document.createElement('div');
  Object.assign(verticalCrosshair.style, {
    position: 'fixed',
    left: `${Math.round(centerX)}px`,
    top: `${Math.round(selectionViewportRect.top - CROSSHAIR_EXTENSION)}px`,
    width: '1px',
    height: `${Math.round(selectionViewportRect.height + CROSSHAIR_EXTENSION * 2)}px`,
    backgroundImage:
      'repeating-linear-gradient(to bottom, rgba(99, 102, 241, 0.4) 0 4px, transparent 4px 8px)',
    pointerEvents: 'none',
  });

  const horizontalCrosshair = document.createElement('div');
  Object.assign(horizontalCrosshair.style, {
    position: 'fixed',
    left: `${Math.round(selectionViewportRect.left - CROSSHAIR_EXTENSION)}px`,
    top: `${Math.round(centerY)}px`,
    width: `${Math.round(selectionViewportRect.width + CROSSHAIR_EXTENSION * 2)}px`,
    height: '1px',
    backgroundImage:
      'repeating-linear-gradient(to right, rgba(99, 102, 241, 0.4) 0 4px, transparent 4px 8px)',
    pointerEvents: 'none',
  });

  const centerDot = document.createElement('div');
  Object.assign(centerDot.style, {
    position: 'fixed',
    left: `${Math.round(centerX - 3)}px`,
    top: `${Math.round(centerY - 3)}px`,
    width: '6px',
    height: '6px',
    borderRadius: '9999px',
    background: 'rgba(99, 102, 241, 0.75)',
    boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.7)',
    pointerEvents: 'none',
  });

  guidesLayer.append(verticalCrosshair, horizontalCrosshair, centerDot);
};
