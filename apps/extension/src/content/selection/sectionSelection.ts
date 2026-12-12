// Section selection UI overlay

import { SECTION_ATTR } from '../section';
import { createCrosshair } from './crosshair';
import { registerSelectionCleanup } from './cleanup';

// Track active section selection state
let sectionSelectionActive = false;

/**
 * Creates an interactive overlay for selecting a section element on the page.
 * Returns a Promise that resolves with section info or null if cancelled.
 */
export const selectSectionElement = () => {
  return new Promise((resolve) => {
    if (sectionSelectionActive) {
      resolve(null);
      return;
    }

    sectionSelectionActive = true;

    const overlay = document.createElement('div');
    overlay.id = 'l-section-overlay';
    overlay.dataset.lOverlay = 'true';
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      cursor: 'none',
      background: 'transparent',
    });

    const highlight = document.createElement('div');
    highlight.dataset.lOverlay = 'true';
    Object.assign(highlight.style, {
      position: 'fixed',
      border: '3px solid #10b981',
      background: 'rgba(16,185,129,0.15)',
      boxSizing: 'border-box',
      pointerEvents: 'none',
      borderRadius: '4px',
      display: 'none',
    });
    overlay.appendChild(highlight);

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
    tooltip.innerHTML = `<span style="color:#10b981">Click</span> to select section • <span style="color:#f59e0b">Esc</span> to cancel`;
    overlay.appendChild(tooltip);

    document.documentElement.appendChild(overlay);

    const crosshairControl = createCrosshair(overlay);

    let currentEl: HTMLElement | null = null;
    let rafId = 0;

    const updateHighlight = (el: Element | null) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      highlight.style.left = `${Math.round(rect.left)}px`;
      highlight.style.top = `${Math.round(rect.top)}px`;
      highlight.style.width = `${Math.round(rect.width)}px`;
      highlight.style.height = `${Math.round(rect.height)}px`;
      highlight.style.display = rect.width > 0 && rect.height > 0 ? 'block' : 'none';
    };

    const onMove = (e: MouseEvent) => {
      crosshairControl.update(e.clientX, e.clientY);
      crosshairControl.setVisible(true);
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        overlay.style.pointerEvents = 'none';
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        overlay.style.pointerEvents = 'auto';
        if (el && el !== currentEl && el !== highlight && el !== tooltip && !el.dataset.lOverlay) {
          currentEl = el;
          updateHighlight(currentEl);
        }
      });
    };

    const cleanup = () => {
      registerSelectionCleanup(null);
      sectionSelectionActive = false;
      overlay.removeEventListener('mousemove', onMove);
      overlay.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey, true);
      if (rafId) cancelAnimationFrame(rafId);
      crosshairControl.destroy();
      overlay.remove();
    };

    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (!currentEl) {
        cleanup();
        resolve(null);
        return;
      }

      const rect = currentEl.getBoundingClientRect();

      if (rect && rect.width > 0 && rect.height > 0) {
        const sectionId = `l-sec-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
        currentEl.setAttribute(SECTION_ATTR, sectionId);

        const scrollY = window.scrollY || window.pageYOffset || 0;
        const scrollX = window.scrollX || window.pageXOffset || 0;

        cleanup();
        resolve({
          sectionId,
          rect: {
            x: Math.round(rect.left + scrollX),
            y: Math.round(rect.top + scrollY),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
          tagName: currentEl.tagName.toLowerCase(),
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        });
      } else {
        cleanup();
        resolve(null);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cleanup();
        resolve(null);
      }
    };

    registerSelectionCleanup(cleanup);
    overlay.addEventListener('mousemove', onMove);
    overlay.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey, true);
  });
};
