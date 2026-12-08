// Section capture helpers

import { detectFixedHeader } from './utils';

// Unique attribute for section capture - used to re-find the element across breakpoints
const SECTION_ATTR = 'data-l-sid';

/**
 * Clear any previously marked section
 */
export const clearMarkedSection = () => {
  const el = document.querySelector(`[${SECTION_ATTR}]`);
  if (el) {
    el.removeAttribute(SECTION_ATTR);
  }
};

/**
 * Find the marked section element and return its bounds
 */
export const findMarkedSection = () => {
  const el = document.querySelector(`[${SECTION_ATTR}]`);
  if (!el) {
    return { found: false, error: 'No marked section found in DOM' };
  }

  const sectionId = el.getAttribute(SECTION_ATTR);
  const fixedHeader = detectFixedHeader();
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    return { found: false, error: 'Section has no dimensions' };
  }

  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollX = window.scrollX || window.pageXOffset || 0;

  return {
    found: true,
    sectionId: sectionId,
    rect: {
      x: Math.round(rect.left + scrollX),
      y: Math.round(rect.top + scrollY),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
    viewportRect: {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    },
    scrollY,
    scrollX,
    viewportHeight: window.innerHeight,
    viewportWidth: window.innerWidth,
    fixedHeader,
  };
};

/**
 * Scroll to position the marked section at the top of the viewport
 */
export const scrollToMarkedSection = () => {
  const el = document.querySelector(`[${SECTION_ATTR}]`);
  if (!el) {
    return { scrolled: false, error: 'No marked section found' };
  }

  const rect = el.getBoundingClientRect();
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const headerInfo = detectFixedHeader();
  const headerOffset = headerInfo && headerInfo.height > 0 ? headerInfo.height : 0;
  const targetScrollY = Math.max(0, rect.top + scrollY - headerOffset);

  window.scrollTo({
    top: targetScrollY,
    left: 0,
    behavior: 'instant',
  });

  const latestHeaderInfo = detectFixedHeader();
  return { scrolled: true, scrolledTo: targetScrollY, header: latestHeaderInfo };
};

export { SECTION_ATTR };
