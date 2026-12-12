// Visible-element anchoring: records what is on screen and scrolls back to it across breakpoints.

import { detectFixedHeader } from './utils';

export type VisibleElement = {
  selector: string;
  tagName: string;
  id: string | null;
  className: string | null;
  absoluteTop: number;
  absoluteLeft: number;
  viewportTop: number;
  viewportLeft: number;
  width: number;
  height: number;
  text: string;
};

export type VisibleElementsPayload = {
  anchorElement: VisibleElement | null;
  elements: VisibleElement[];
  originalScrollY: number;
  originalScrollX: number;
  viewportHeight: number;
  viewportWidth: number;
};

/**
 * Get page metrics

/**
 * Get the first fully visible element in the current viewport
 * This element will be used as the anchor point for screenshots across breakpoints
 */
export const getVisibleElements = (): VisibleElementsPayload => {
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollX = window.scrollX || window.pageXOffset || 0;

  const selectors = [
    'main',
    'section',
    'article',
    'aside',
    'footer',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    '[id]',
    '[class]',
    'div',
    'form',
    'table',
    'ul',
    'ol',
    'p',
    'img',
  ];

  const fullyVisibleElements: VisibleElement[] = [];
  const processedElements = new Set();

  const allElements = document.querySelectorAll(selectors.join(','));

  for (const el of allElements) {
    if (processedElements.has(el)) continue;
    const tagName = el.tagName.toLowerCase();
    if (['script', 'style', 'meta', 'link', 'noscript'].includes(tagName)) continue;
    if (['nav', 'header'].includes(tagName)) continue;
    if (el.closest('nav') || el.closest('header')) continue;

    const computedStyle = window.getComputedStyle(el);
    if (computedStyle.position === 'fixed' || computedStyle.position === 'sticky') continue;

    const elId = (el.id || '').toLowerCase();
    const elClass = (el.className || '').toString().toLowerCase();
    const navKeywords = ['nav', 'navbar', 'topbar', 'top-bar', 'menu', 'toolbar'];
    const isNavElement = navKeywords.some(
      (keyword) => elId.includes(keyword) || elClass.includes(keyword)
    );
    if (isNavElement) continue;

    const rect = el.getBoundingClientRect();

    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.width < 50 || rect.height < 30) continue;

    const isFullyVisible =
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= viewportHeight &&
      rect.right <= viewportWidth;

    if (isFullyVisible) {
      let selector = '';

      if (el.id) {
        selector = `#${el.id}`;
      } else if (el.className && typeof el.className === 'string' && el.className.trim()) {
        const firstClass = el.className.trim().split(/\s+/)[0];
        if (firstClass && !firstClass.includes(':')) {
          selector = `${tagName}.${firstClass}`;
        }
      }

      if (!selector) {
        const siblings = el.parentElement
          ? Array.from(el.parentElement.children).filter((c) => c.tagName === el.tagName)
          : [];
        const index = siblings.indexOf(el);
        selector = `${tagName}:nth-of-type(${index + 1})`;
      }

      fullyVisibleElements.push({
        selector,
        tagName,
        id: el.id || null,
        className: el.className || null,
        absoluteTop: rect.top + scrollY,
        absoluteLeft: rect.left + scrollX,
        viewportTop: rect.top,
        viewportLeft: rect.left,
        width: rect.width,
        height: rect.height,
        text: el.textContent?.substring(0, 50)?.trim() || '',
      });

      processedElements.add(el);
    }
  }

  fullyVisibleElements.sort((a, b) => a.viewportTop - b.viewportTop);

  const anchorElement = fullyVisibleElements.length > 0 ? fullyVisibleElements[0] : null;

  return {
    anchorElement,
    elements: fullyVisibleElements,
    originalScrollY: scrollY,
    originalScrollX: scrollX,
    viewportHeight,
    viewportWidth,
  };
};

/**
 * Scroll to position the anchor element at the top of the viewport
 */
export const scrollToFirstVisible = (data: VisibleElementsPayload | null) => {
  if (!data || !data.anchorElement) {
    if (data && Number.isFinite(data.originalScrollY)) {
      // Restore the original position even when it is 0 (page top).
      window.scrollTo({
        top: data.originalScrollY,
        left: data.originalScrollX || 0,
        behavior: 'instant',
      });
      return { found: false, fallbackScroll: data.originalScrollY };
    }
    return { found: false };
  }

  const anchor = data.anchorElement;
  let el: HTMLElement | null = null;

  if (anchor.id) {
    el = document.getElementById(anchor.id);
  }

  if (!el && anchor.selector) {
    try {
      el = document.querySelector(anchor.selector) as HTMLElement | null;
    } catch {
      // Invalid selector, skip
    }
  }

  if (el) {
    const rect = el.getBoundingClientRect();

    if (rect.width > 0 && rect.height > 0) {
      const elementDocumentTop = rect.top + window.scrollY;
      const headerInfo = detectFixedHeader();
      const headerOffset = headerInfo && headerInfo.height > 0 ? headerInfo.height : 0;
      const targetScrollY = Math.max(0, elementDocumentTop - headerOffset);

      window.scrollTo({
        top: targetScrollY,
        left: 0,
        behavior: 'instant',
      });

      const latestHeaderInfo = detectFixedHeader();
      return {
        found: true,
        element: anchor.selector,
        scrolledTo: targetScrollY,
        header: latestHeaderInfo,
      };
    }
  }

  // Fallback: try other elements in the list
  if (data.elements && data.elements.length > 1) {
    for (let i = 1; i < data.elements.length; i++) {
      const elInfo = data.elements[i];
      let fallbackEl: HTMLElement | null = null;

      if (elInfo.id) {
        fallbackEl = document.getElementById(elInfo.id);
      }
      if (!fallbackEl && elInfo.selector) {
        try {
          fallbackEl = document.querySelector(elInfo.selector) as HTMLElement | null;
        } catch {
          // Invalid selector, skip
        }
      }

      if (fallbackEl) {
        const rect = fallbackEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const headerInfo = detectFixedHeader();
          const headerOffset = headerInfo && headerInfo.height > 0 ? headerInfo.height : 0;
          const targetScrollY = Math.max(0, rect.top + window.scrollY - headerOffset);
          window.scrollTo({
            top: Math.max(0, targetScrollY),
            left: 0,
            behavior: 'instant',
          });
          const latestHeaderInfo = detectFixedHeader();
          return {
            found: true,
            element: elInfo.selector,
            scrolledTo: targetScrollY,
            header: latestHeaderInfo,
          };
        }
      }
    }
  }

  // Final fallback: use original scroll position
  if (Number.isFinite(data.originalScrollY)) {
    window.scrollTo({
      top: data.originalScrollY,
      left: data.originalScrollX || 0,
      behavior: 'instant',
    });
    return { found: false, fallbackScroll: data.originalScrollY };
  }

  console.warn('Could not find anchor element');
  return { found: false };
};
