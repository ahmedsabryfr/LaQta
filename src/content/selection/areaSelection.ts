// Area selection UI overlay

import { createCrosshair } from './crosshair';
import { registerSelectionCleanup } from './cleanup';

/**
 * Creates an interactive overlay for selecting a rectangular area.
 * Returns a Promise that resolves with area rect or null if cancelled.
 */
export const selectAreaRect = () => {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'l-area-overlay';
    overlay.dataset.lOverlay = 'true';
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      cursor: 'none',
    });

    const mask = document.createElement('div');
    mask.dataset.lOverlay = 'true';
    Object.assign(mask.style, {
      position: 'absolute',
      inset: '0',
      background: 'rgba(0,0,0,0.5)',
      pointerEvents: 'none',
    });
    overlay.appendChild(mask);

    const tooltip = document.createElement('div');
    tooltip.dataset.lOverlay = 'true';
    Object.assign(tooltip.style, {
      position: 'fixed',
      bottom: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: 'rgba(17,24,39,0.95)',
      color: '#fff',
      padding: '12px 20px',
      borderRadius: '12px',
      fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      fontSize: '14px',
      fontWeight: '500',
      zIndex: '2147483647',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
      pointerEvents: 'none',
      textAlign: 'center',
    });
    tooltip.innerHTML = `<span style="color:#3b82f6">Drag</span> to select region • <span style="color:#f59e0b">Esc</span> to cancel`;
    overlay.appendChild(tooltip);

    const box = document.createElement('div');
    box.dataset.lOverlay = 'true';
    Object.assign(box.style, {
      position: 'absolute',
      border: '2px dashed #3b82f6',
      background: 'rgba(59,130,246,0.15)',
      boxSizing: 'border-box',
      display: 'none',
      pointerEvents: 'none',
    });
    overlay.appendChild(box);

    let startX = 0,
      startY = 0,
      curX = 0,
      curY = 0,
      isDragging = false;

    const crosshairControl = createCrosshair(overlay);

    const onMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      isDragging = true;
      crosshairControl.setVisible(false);
      startX = e.clientX;
      startY = e.clientY;
      curX = startX;
      curY = startY;
      box.style.display = 'block';
      updateBox();
    };

    const onMouseMove = (e: MouseEvent) => {
      crosshairControl.update(e.clientX, e.clientY);
      crosshairControl.setVisible(!isDragging);
      if (!isDragging) return;
      curX = e.clientX;
      curY = e.clientY;
      updateBox();
    };

    const onMouseUp = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isDragging) return;
      isDragging = false;
      const left = Math.min(startX, curX);
      const top = Math.min(startY, curY);
      const width = Math.abs(curX - startX);
      const height = Math.abs(curY - startY);
      cleanup();
      if (width > 2 && height > 2) {
        resolve({
          x: Math.round(left + window.scrollX),
          y: Math.round(top + window.scrollY),
          width: Math.round(width),
          height: Math.round(height),
        });
      } else {
        resolve(null);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cleanup();
        resolve(null);
      } else if (e.key === 'Enter' && isDragging) {
        e.preventDefault();
        e.stopPropagation();
        const left = Math.min(startX, curX);
        const top = Math.min(startY, curY);
        const width = Math.abs(curX - startX);
        const height = Math.abs(curY - startY);
        cleanup();
        if (width > 5 && height > 5) {
          resolve({
            x: Math.round(left + window.scrollX),
            y: Math.round(top + window.scrollY),
            width: Math.round(width),
            height: Math.round(height),
          });
        } else {
          resolve(null);
        }
      }
    };

    const blockEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };

    const updateBox = () => {
      const left = Math.min(startX, curX);
      const top = Math.min(startY, curY);
      const width = Math.abs(curX - startX);
      const height = Math.abs(curY - startY);
      Object.assign(box.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
    };

    document.documentElement.appendChild(overlay);

    overlay.addEventListener('mousedown', onMouseDown, true);
    overlay.addEventListener('mousemove', onMouseMove, true);
    overlay.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('click', blockEvent, false);
    window.addEventListener('mousedown', blockEvent, false);
    window.addEventListener('mouseup', blockEvent, false);
    window.addEventListener('scroll', blockEvent, false);

    const cleanup = () => {
      registerSelectionCleanup(null);
      overlay.removeEventListener('mousedown', onMouseDown, true);
      overlay.removeEventListener('mousemove', onMouseMove, true);
      overlay.removeEventListener('mouseup', onMouseUp, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('click', blockEvent, false);
      window.removeEventListener('mousedown', blockEvent, false);
      window.removeEventListener('mouseup', blockEvent, false);
      window.removeEventListener('scroll', blockEvent, false);
      crosshairControl.destroy();
      overlay.remove();
    };

    registerSelectionCleanup(cleanup);
  });
};
