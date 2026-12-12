// Interactive overlay for adjusting a selected region (move, resize, choose output action).

import type { OutputAction, Rect } from '@/types/common';
import { registerSelectionCleanup } from '../cleanup';
import {
  HANDLE_POSITIONS,
  MIN_SELECTION_SIZE,
  resizeSelectionRect,
  type HandlePosition,
} from '../resizeSelectionRect';
import type { ViewportRect } from '../distanceGuides';
import { createOverlayElements } from './elements';
import { createToolbar } from './toolbar';
import { applyHandleVisuals, createHandleElement, placeHandleElements } from './handles';
import { drawGuides } from './guides';
import {
  computeHudPosition,
  computeToolbarPosition,
  getHandleCursor,
  roundRect,
  toViewport,
  toViewportRect,
  type ViewportBox,
} from './geometry';

interface EditRegionResult {
  rect: Rect;
  action: OutputAction;
}

interface EditRegionOptions {
  allowEdit?: boolean;
}

/**
 * Creates an interactive overlay for editing/adjusting a selected region.
 * Returns a Promise that resolves with { rect, action } or null if cancelled.
 */
export const editSelectedRegion = (
  initialRect: Rect | null,
  options: EditRegionOptions = {}
): Promise<EditRegionResult | null> => {
  return new Promise((resolve) => {
    if (!initialRect) return resolve(null);
    const allowEdit = options.allowEdit !== false;

    let docRect: Rect = { ...initialRect };
    let activeInteraction: 'drag' | 'resize' | null = null;
    let activeHandle: HandlePosition | null = null;
    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let startRect: Rect | null = null;
    let isHoveringSelection = false;
    let isHoveringToolbar = false;
    const { overlay, box, guidesLayer, hud, hudMetrics } = createOverlayElements();

    const blockEvent = (e: Event): void => {
      if (overlay.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };

    const { toolbar, btnDownload, btnCopy, btnEdit, btnCancel } = createToolbar(allowEdit);

    const handles = new Map<HandlePosition, HTMLDivElement>();

    const makeHandle = (pos: HandlePosition): void => {
      const handle = createHandleElement(pos);
      box.appendChild(handle);
      handles.set(pos, handle);

      handle.addEventListener('pointerenter', () => {
        isHoveringSelection = true;
        activeHandle = pos;
        render();
      });
      handle.addEventListener('pointerleave', () => {
        if (activeInteraction === 'resize' && activeHandle === pos) return;
        activeHandle = activeInteraction === 'resize' ? activeHandle : null;
        isHoveringSelection = activeInteraction !== null || box.matches(':hover');
        render();
      });
      handle.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        activePointerId = e.pointerId;
        activeInteraction = 'resize';
        activeHandle = pos;
        startRect = { ...docRect };
        startX = e.clientX;
        startY = e.clientY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        overlay.style.cursor = getHandleCursor(pos);
        render();
      });
    };

    HANDLE_POSITIONS.forEach(makeHandle);

    overlay.append(box, guidesLayer, hud, toolbar);
    document.documentElement.appendChild(overlay);

    const updateHandleVisuals = (): void => {
      applyHandleVisuals(handles, box, { activeHandle, isHoveringSelection, activeInteraction });
    };

    const placeHandles = (): void => {
      placeHandleElements(handles, toViewport(docRect));
    };

    const clearGuides = (): void => {
      guidesLayer.replaceChildren();
    };

    const syncInteractionAnchor = (): void => {
      if (activeInteraction === null) return;
      startRect = { ...docRect };
      startX = lastPointerX;
      startY = lastPointerY;
    };

    const nudgeRect = (deltaX: number, deltaY: number): void => {
      docRect = {
        ...docRect,
        x: Math.max(0, docRect.x + deltaX),
        y: Math.max(0, docRect.y + deltaY),
      };
      syncInteractionAnchor();
      render();
    };

    const resizeFromPointer = (
      deltaX: number,
      deltaY: number,
      preserveAspectRatio: boolean,
      resizeFromCenter: boolean
    ): void => {
      if (!startRect || !activeHandle) return;
      docRect = resizeSelectionRect({
        startRect,
        handlePosition: activeHandle,
        deltaX,
        deltaY,
        preserveAspectRatio,
        resizeFromCenter,
        minSize: MIN_SELECTION_SIZE,
      });
      render();
    };
    const renderGuides = (selectionViewportRect: ViewportRect, uiBounds: ViewportBox[]): void => {
      clearGuides();
      if (activeInteraction === null) return;

      drawGuides(guidesLayer, selectionViewportRect, uiBounds);
    };

    const render = (): void => {
      updateHandleVisuals();

      const vp = toViewport(docRect);
      Object.assign(box.style, {
        left: `${vp.left}px`,
        top: `${vp.top}px`,
        width: `${vp.width}px`,
        height: `${vp.height}px`,
        cursor: activeInteraction === 'drag' ? 'move' : 'move',
      });

      hudMetrics.textContent = `${Math.round(docRect.width)}×${Math.round(docRect.height)}`;
      const hudRect = hud.getBoundingClientRect();
      const hudWidth = hudRect.width || 160;
      const hudHeight = hudRect.height || 54;
      const { left: hudLeft, top: hudTop } = computeHudPosition(vp, hudWidth, hudHeight);

      hud.style.left = `${Math.round(hudLeft)}px`;
      hud.style.top = `${Math.round(hudTop)}px`;

      const toolbarRect = toolbar.getBoundingClientRect();
      const toolbarWidth = toolbarRect.width || (allowEdit ? 180 : 140);
      const toolbarHeight = toolbarRect.height || 48;
      const { left: toolbarLeft, top: toolbarTop } = computeToolbarPosition(
        vp,
        toolbarWidth,
        toolbarHeight
      );

      toolbar.style.left = `${Math.round(toolbarLeft)}px`;
      toolbar.style.top = `${Math.round(toolbarTop)}px`;

      renderGuides(toViewportRect(docRect), [
        { left: hudLeft, top: hudTop, width: hudWidth, height: hudHeight },
        { left: toolbarLeft, top: toolbarTop, width: toolbarWidth, height: toolbarHeight },
      ]);
      placeHandles();
    };

    const endInteraction = (): void => {
      activeInteraction = null;
      activePointerId = null;
      startRect = null;
      overlay.style.cursor = 'default';
      if (!isHoveringSelection) {
        activeHandle = null;
      }
      render();
    };

    const cleanupAndResolve = (result: EditRegionResult | null): void => {
      registerSelectionCleanup(null);
      window.removeEventListener('scroll', onWindowScroll, true);
      window.removeEventListener('resize', onWindowResize, true);
      window.removeEventListener('click', blockEvent, false);
      window.removeEventListener('pointerdown', blockEvent, false);
      window.removeEventListener('pointerup', blockEvent, false);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
      overlay.remove();
      resolve(
        result
          ? {
              ...result,
              rect: roundRect(result.rect),
            }
          : null
      );
    };

    const onWindowScroll = (): void => {
      render();
    };
    const onWindowResize = (): void => {
      render();
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      if (activeInteraction === 'drag' && startRect) {
        docRect = {
          ...docRect,
          x: Math.max(0, startRect.x + (e.clientX - startX)),
          y: Math.max(0, startRect.y + (e.clientY - startY)),
        };
        render();
        return;
      }

      if (activeInteraction === 'resize' && startRect && activeHandle) {
        resizeFromPointer(
          e.clientX - startX,
          e.clientY - startY,
          e.shiftKey && activeHandle.length === 2,
          e.altKey
        );
      }
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (activeInteraction === null) return;
      endInteraction();
    };

    const onKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cleanupAndResolve(null);
        return;
      }

      if (e.ctrlKey || e.metaKey) return;

      const key = e.key.toLowerCase();
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 10 : 1;
        const deltaX = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const deltaY = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        if (activeInteraction === 'resize' && activeHandle) {
          docRect = resizeSelectionRect({
            startRect: docRect,
            handlePosition: activeHandle,
            deltaX,
            deltaY,
            preserveAspectRatio: false,
            resizeFromCenter: e.altKey,
            minSize: MIN_SELECTION_SIZE,
          });
          syncInteractionAnchor();
          render();
          return;
        }

        nudgeRect(deltaX, deltaY);
        return;
      }

      if (e.altKey) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        cleanupAndResolve({ rect: docRect, action: 'download' });
      } else if (key === 'c') {
        e.preventDefault();
        e.stopPropagation();
        cleanupAndResolve({ rect: docRect, action: 'copy' });
      } else if ((key === 'e' || key === 'a') && allowEdit) {
        // E opens the editor; A is kept from when the action was called Annotate.
        e.preventDefault();
        e.stopPropagation();
        cleanupAndResolve({ rect: docRect, action: 'annotate' });
      }
    };

    box.addEventListener('pointerenter', () => {
      isHoveringSelection = true;
      render();
    });
    box.addEventListener('pointerleave', () => {
      if (activeInteraction !== null) return;
      isHoveringSelection = false;
      if (!isHoveringToolbar) {
        activeHandle = null;
      }
      render();
    });
    box.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.target !== box) return;
      e.preventDefault();
      e.stopPropagation();
      activePointerId = e.pointerId;
      activeInteraction = 'drag';
      activeHandle = null;
      startRect = { ...docRect };
      startX = e.clientX;
      startY = e.clientY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      overlay.style.cursor = 'move';
      render();
    });

    toolbar.addEventListener('pointerenter', () => {
      isHoveringToolbar = true;
    });
    toolbar.addEventListener('pointerleave', () => {
      isHoveringToolbar = false;
    });

    btnCancel.onclick = () => cleanupAndResolve(null);
    btnDownload.onclick = () => cleanupAndResolve({ rect: docRect, action: 'download' });
    btnCopy.onclick = () => cleanupAndResolve({ rect: docRect, action: 'copy' });
    if (btnEdit) {
      btnEdit.onclick = () => cleanupAndResolve({ rect: docRect, action: 'annotate' });
    }

    registerSelectionCleanup(() => cleanupAndResolve(null));
    window.addEventListener('scroll', onWindowScroll, true);
    window.addEventListener('resize', onWindowResize, true);
    window.addEventListener('click', blockEvent, false);
    window.addEventListener('pointerdown', blockEvent, false);
    window.addEventListener('pointerup', blockEvent, false);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);

    render();
  });
};
