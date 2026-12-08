// Resize-handle DOM, visual state and placement for the region editor.

import { HANDLE_SIZE, getHandleCursor, type ViewportBox } from './geometry';
import type { HandlePosition } from '../resizeSelectionRect';

export const createHandleElement = (pos: HandlePosition): HTMLDivElement => {
  const handle = document.createElement('div');
  const grip = document.createElement('div');

  handle.dataset.lOverlay = 'true';
  handle.dataset.pos = pos;
  Object.assign(handle.style, {
    position: 'absolute',
    width: `${HANDLE_SIZE}px`,
    height: `${HANDLE_SIZE}px`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: getHandleCursor(pos),
    touchAction: 'none',
  });

  const isEdgeHandle = pos === 'n' || pos === 's' || pos === 'e' || pos === 'w';
  Object.assign(grip.style, {
    width: isEdgeHandle ? (pos === 'n' || pos === 's' ? '14px' : '6px') : '12px',
    height: isEdgeHandle ? (pos === 'n' || pos === 's' ? '6px' : '14px') : '12px',
    borderRadius: isEdgeHandle ? '9999px' : '4px',
    background: '#f8fafc',
    border: '2px solid #6366f1',
    boxShadow: '0 4px 10px rgba(15, 23, 42, 0.18)',
    transition:
      'transform 120ms ease, background 120ms ease, border-color 120ms ease, box-shadow 120ms ease',
  });

  handle.appendChild(grip);
  return handle;
};

export interface HandleVisualState {
  activeHandle: HandlePosition | null;
  isHoveringSelection: boolean;
  activeInteraction: 'drag' | 'resize' | null;
}

export const applyHandleVisuals = (
  handles: Map<HandlePosition, HTMLDivElement>,
  box: HTMLDivElement,
  { activeHandle, isHoveringSelection, activeInteraction }: HandleVisualState
): void => {
  handles.forEach((handle, pos) => {
    const grip = handle.firstElementChild as HTMLDivElement | null;
    if (!grip) return;
    const isActive = activeHandle === pos;
    const isCornerHandle = pos.length === 2;
    grip.style.background = isActive ? '#c7d2fe' : '#f8fafc';
    grip.style.borderColor = isActive ? '#4f46e5' : '#6366f1';
    grip.style.transform = isActive ? 'scale(1.08)' : 'scale(1)';
    grip.style.boxShadow = isActive
      ? '0 6px 16px rgba(79, 70, 229, 0.32)'
      : '0 4px 10px rgba(15, 23, 42, 0.18)';
    handle.style.opacity =
      isHoveringSelection || isActive || activeInteraction !== null
        ? '1'
        : isCornerHandle
          ? '0.96'
          : '0.9';
  });

  box.style.borderColor = isHoveringSelection || activeInteraction !== null ? '#818cf8' : '#6366f1';
  box.style.boxShadow =
    isHoveringSelection || activeInteraction !== null
      ? '0 0 0 9999px rgba(15, 23, 42, 0.48), 0 0 0 1px rgba(129, 140, 248, 0.28), 0 14px 40px rgba(15, 23, 42, 0.24)'
      : '0 0 0 9999px rgba(15, 23, 42, 0.48)';
};

export const placeHandleElements = (
  handles: Map<HandlePosition, HTMLDivElement>,
  vp: ViewportBox
): void => {
  handles.forEach((handle, pos) => {
    const x = pos.includes('e')
      ? vp.width - HANDLE_SIZE / 2
      : pos.includes('w')
        ? -HANDLE_SIZE / 2
        : vp.width / 2 - HANDLE_SIZE / 2;
    const y = pos.includes('s')
      ? vp.height - HANDLE_SIZE / 2
      : pos.includes('n')
        ? -HANDLE_SIZE / 2
        : vp.height / 2 - HANDLE_SIZE / 2;
    handle.style.left = `${Math.round(x)}px`;
    handle.style.top = `${Math.round(y)}px`;
  });
};
