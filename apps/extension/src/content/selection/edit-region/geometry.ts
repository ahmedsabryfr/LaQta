// Pure rect / viewport math and shared constants for the region editor.

import type { Rect } from '@/types/common';
import type { HandlePosition } from '../resizeSelectionRect';
import type { ViewportRect } from '../distanceGuides';

export interface ViewportBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const HANDLE_SIZE = 24;
export const VIEWPORT_GUIDE_MIN_GAP = 10;
export const CROSSHAIR_EXTENSION = 20;
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);
export const roundRect = (rect: Rect): Rect => ({
  x: Math.round(rect.x),
  y: Math.round(rect.y),
  width: Math.round(rect.width),
  height: Math.round(rect.height),
});

export const getHandleCursor = (pos: HandlePosition): string => {
  if (pos === 'n' || pos === 's') return 'ns-resize';
  if (pos === 'e' || pos === 'w') return 'ew-resize';
  return pos === 'ne' || pos === 'sw' ? 'nesw-resize' : 'nwse-resize';
};

export const toViewport = (r: Rect): ViewportBox => ({
  left: Math.round(r.x - window.scrollX),
  top: Math.round(r.y - window.scrollY),
  width: Math.round(r.width),
  height: Math.round(r.height),
});

export const toViewportRect = (r: Rect): ViewportRect => {
  const left = r.x - window.scrollX;
  const top = r.y - window.scrollY;
  return {
    left,
    top,
    right: left + r.width,
    bottom: top + r.height,
    width: r.width,
    height: r.height,
  };
};

export const intersectsRect = (a: ViewportBox, b: ViewportBox): boolean =>
  a.left < b.left + b.width &&
  a.left + a.width > b.left &&
  a.top < b.top + b.height &&
  a.top + a.height > b.top;

export const estimateLabelWidth = (text: string): number => Math.max(32, text.length * 7 + 18);

/** Places the size HUD above the selection, flipping below / clamping when it would overflow. */
export const computeHudPosition = (
  vp: ViewportBox,
  hudWidth: number,
  hudHeight: number
): { left: number; top: number } => {
  let hudLeft = vp.left;
  let hudTop = vp.top - hudHeight - 12;

  if (hudTop < 12) {
    hudTop = vp.top + vp.height + 12;
  }
  if (hudTop + hudHeight > window.innerHeight - 12) {
    hudTop = clamp(vp.top + 12, 12, window.innerHeight - hudHeight - 12);
  }
  hudLeft = clamp(hudLeft, 12, window.innerWidth - hudWidth - 12);
  return { left: hudLeft, top: hudTop };
};

/** Places the action toolbar below the selection, flipping above / clamping when it would overflow. */
export const computeToolbarPosition = (
  vp: ViewportBox,
  toolbarWidth: number,
  toolbarHeight: number
): { left: number; top: number } => {
  let toolbarLeft = vp.left + vp.width / 2 - toolbarWidth / 2;
  toolbarLeft = clamp(toolbarLeft, 12, window.innerWidth - toolbarWidth - 12);

  let toolbarTop = vp.top + vp.height + 16;
  if (toolbarTop + toolbarHeight > window.innerHeight - 12) {
    toolbarTop = vp.top - toolbarHeight - 16;
  }
  if (toolbarTop < 12) {
    toolbarTop = clamp(
      vp.top + vp.height - toolbarHeight - 12,
      12,
      window.innerHeight - toolbarHeight - 12
    );
  }
  return { left: toolbarLeft, top: toolbarTop };
};
