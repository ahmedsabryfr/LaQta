// Element selection UI overlay

import type { Rect } from '@/types/common';
import { registerSelectionCleanup } from './cleanup';

/**
 * Creates an interactive overlay for selecting an element on the page.
 * Returns a Promise that resolves with element rect or null if cancelled.
 */
export const selectElementRect = (): Promise<Rect | null> => {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'l-element-overlay';
    overlay.dataset.lOverlay = 'true';
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      pointerEvents: 'none',
    });

    const highlight = document.createElement('div');
    highlight.dataset.lOverlay = 'true';
    Object.assign(highlight.style, {
      position: 'fixed',
      border: '1.5px solid #6366f1',
      boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.5)',
      background: 'transparent',
      boxSizing: 'border-box',
      pointerEvents: 'none',
      transition: 'all 0.1s ease-out',
    });
    overlay.appendChild(highlight);

    const tooltip = document.createElement('div');
    tooltip.dataset.lOverlay = 'true';
    Object.assign(tooltip.style, {
      position: 'fixed',
      bottom: '32px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: 'rgba(15, 23, 42, 0.8)',
      color: '#f8fafc',
      padding: '10px 16px',
      borderRadius: '9999px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      letterSpacing: '0.3px',
      fontWeight: '500',
      zIndex: '2147483647',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      border: '1px solid rgba(255,255,255,0.1)',
      pointerEvents: 'none',
      textAlign: 'center',
    });
    tooltip.innerHTML = `<span style="color:#818cf8">Click</span> to select element &nbsp;&nbsp;<span style="color:#475569">|</span>&nbsp;&nbsp; <span style="color:#94a3b8">Esc</span> to cancel`;
    overlay.appendChild(tooltip);

    document.documentElement.appendChild(overlay);

    let currentEl: HTMLElement | null = null;
    let rafId = 0;

    const updateHighlight = (el: HTMLElement | null): void => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      highlight.style.left = `${Math.round(rect.left)}px`;
      highlight.style.top = `${Math.round(rect.top)}px`;
      highlight.style.width = `${Math.round(rect.width)}px`;
      highlight.style.height = `${Math.round(rect.height)}px`;
      highlight.style.display = rect.width > 0 && rect.height > 0 ? 'block' : 'none';
    };

    const onMove = (e: MouseEvent): void => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        if (
          el &&
          el !== currentEl &&
          el !== highlight &&
          el !== tooltip &&
          !(el as HTMLElement).dataset?.lOverlay
        ) {
          currentEl = el;
          updateHighlight(currentEl);
        }
      });
    };

    const cleanup = (): void => {
      registerSelectionCleanup(null);
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('mousedown', block, true);
      window.removeEventListener('mouseup', block, true);
      window.removeEventListener('keydown', onKey, true);
      if (rafId) cancelAnimationFrame(rafId);
      overlay.remove();
    };

    const onScroll = (): void => {
      if (currentEl) updateHighlight(currentEl);
    };

    const block = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };

    const onClick = (e: MouseEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const el =
        currentEl || (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null);
      const rect = el ? el.getBoundingClientRect() : null;
      cleanup();
      if (rect && rect.width > 0 && rect.height > 0) {
        resolve({
          x: Math.round(rect.left + window.scrollX),
          y: Math.round(rect.top + window.scrollY),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      } else {
        resolve(null);
      }
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cleanup();
        resolve(null);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const el =
          currentEl ||
          (document.elementFromPoint(
            window.innerWidth / 2,
            window.innerHeight / 2
          ) as HTMLElement | null);
        const rect = el ? el.getBoundingClientRect() : null;
        cleanup();
        if (rect && rect.width > 0 && rect.height > 0) {
          resolve({
            x: Math.round(rect.left + window.scrollX),
            y: Math.round(rect.top + window.scrollY),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        } else {
          resolve(null);
        }
      }
    };

    registerSelectionCleanup(cleanup);
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('click', onClick, true);
    window.addEventListener('mousedown', block, true);
    window.addEventListener('mouseup', block, true);
    window.addEventListener('keydown', onKey, true);
  });
};
