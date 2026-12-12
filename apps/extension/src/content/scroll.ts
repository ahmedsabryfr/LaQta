// Scroll-related functions for content script

import { convertStickyElements } from './sticky';
import { CONTENT_SCROLL_VIEWPORT_RATIO } from '@/shared/captureTiming';

type ScrollResult = {
  from?: number;
  to: number;
  reached_bottom?: boolean;
  reached_top?: boolean;
};

/**
 * Get page metrics
 */
export const getPageMetrics = () => {
  const body = document.body;
  const html = document.documentElement;
  const width = Math.max(
    body.scrollWidth,
    body.offsetWidth,
    body.clientWidth,
    html.scrollWidth,
    html.offsetWidth,
    html.clientWidth,
    window.innerWidth
  );
  const height = Math.max(
    body.scrollHeight,
    body.offsetHeight,
    body.clientHeight,
    html.scrollHeight,
    html.offsetHeight,
    html.clientHeight,
    window.innerHeight
  );
  return {
    width,
    height,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    scrollX: window.scrollX || window.pageXOffset || 0,
    scrollY: window.scrollY || window.pageYOffset || 0,
  };
};

/**
 * Scroll to top instantly
 */
export const scrollToTop = () => {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  } catch (_) {
    window.scrollTo(0, 0);
  }
};

/**
 * Scroll down by amount
 */
export const scrollDown = (
  amount = window.innerHeight * CONTENT_SCROLL_VIEWPORT_RATIO
): ScrollResult => {
  const currentY = window.scrollY || window.pageYOffset || 0;
  const targetY = currentY + amount;
  const maxY =
    Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight,
      document.body.clientHeight,
      document.documentElement.clientHeight
    ) - window.innerHeight;

  const finalY = Math.min(targetY, maxY);

  try {
    window.scrollTo({
      top: finalY,
      left: window.scrollX || window.pageXOffset || 0,
      behavior: 'smooth',
    });
  } catch (_) {
    window.scrollTo(window.scrollX || window.pageXOffset || 0, finalY);
  }

  return {
    from: currentY,
    to: finalY,
    reached_bottom: finalY >= maxY,
  };
};

/**
 * Scroll up by amount
 */
export const scrollUp = (
  amount = window.innerHeight * CONTENT_SCROLL_VIEWPORT_RATIO
): ScrollResult => {
  const currentY = window.scrollY || window.pageYOffset || 0;
  const targetY = Math.max(0, currentY - amount);

  try {
    window.scrollTo({
      top: targetY,
      left: window.scrollX || window.pageXOffset || 0,
      behavior: 'smooth',
    });
  } catch (_) {
    window.scrollTo(window.scrollX || window.pageXOffset || 0, targetY);
  }

  return {
    from: currentY,
    to: targetY,
    reached_top: targetY <= 0,
  };
};

/**
 * Scroll to bottom
 */
export const scrollToBottom = () => {
  const maxY =
    Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight,
      document.body.clientHeight,
      document.documentElement.clientHeight
    ) - window.innerHeight;

  try {
    window.scrollTo({
      top: maxY,
      left: window.scrollX || window.pageXOffset || 0,
      behavior: 'smooth',
    });
  } catch (_) {
    window.scrollTo(window.scrollX || window.pageXOffset || 0, maxY);
  }

  return { to: maxY };
};

/**
 * Scroll down with sticky element conversion
 */
export const scrollDownWithSticky = (
  amount = window.innerHeight * CONTENT_SCROLL_VIEWPORT_RATIO,
  convertSticky = true
): ScrollResult => {
  if (convertSticky) {
    convertStickyElements();
  }
  return scrollDown(amount);
};

/**
 * Scroll up with sticky element conversion
 */
export const scrollUpWithSticky = (
  amount = window.innerHeight * CONTENT_SCROLL_VIEWPORT_RATIO,
  convertSticky = true
): ScrollResult => {
  if (convertSticky) {
    convertStickyElements();
  }
  return scrollUp(amount);
};
