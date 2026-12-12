// Sticky/fixed element conversion utilities

import type { ConvertedElement, ConvertedInlineStyle } from '@/types/background';

const createStickyId = () => `l-sticky-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type ConvertedProperty = 'position' | 'top' | 'right' | 'bottom' | 'left';

const captureInlineStyles = (
  element: HTMLElement,
  properties: ConvertedProperty[]
): Record<string, ConvertedInlineStyle> => {
  const originals: Record<string, ConvertedInlineStyle> = {};

  for (const property of properties) {
    originals[property] = {
      value: element.style.getPropertyValue(property),
      priority: element.style.getPropertyPriority(property),
    };
  }

  return originals;
};

/**
 * Convert sticky/fixed elements to static/absolute
 */
export const convertStickyElements = (): ConvertedElement[] => {
  const convertedElements: ConvertedElement[] = [];
  const allElements = document.querySelectorAll<HTMLElement>('*');

  for (const el of allElements) {
    const style = window.getComputedStyle(el);
    const position = style.position;

    if (position === 'fixed' || position === 'sticky') {
      const id = el.dataset.lStickyId || createStickyId();
      el.dataset.lStickyId = id;

      const touchedProperties: ConvertedProperty[] = ['position'];

      if (position === 'sticky') {
        touchedProperties.push('top', 'right', 'bottom', 'left');
      } else {
        if (style.top !== 'auto') touchedProperties.push('top');
        if (style.right !== 'auto') touchedProperties.push('right');
        if (style.bottom !== 'auto') touchedProperties.push('bottom');
        if (style.left !== 'auto') touchedProperties.push('left');
      }

      const originalData: ConvertedElement = {
        id,
        originalStyles: captureInlineStyles(el, touchedProperties),
      };

      convertedElements.push(originalData);

      if (position === 'fixed') {
        el.style.setProperty('position', 'absolute', 'important');
        if (style.top !== 'auto') {
          el.style.setProperty('top', style.top, 'important');
        }
        if (style.right !== 'auto') {
          el.style.setProperty('right', style.right, 'important');
        }
        if (style.bottom !== 'auto') {
          el.style.setProperty('bottom', style.bottom, 'important');
        }
        if (style.left !== 'auto') {
          el.style.setProperty('left', style.left, 'important');
        }
      } else if (position === 'sticky') {
        el.style.setProperty('position', 'static', 'important');
        el.style.removeProperty('top');
        el.style.removeProperty('right');
        el.style.removeProperty('bottom');
        el.style.removeProperty('left');
      }
    }
  }

  return convertedElements;
};

/**
 * Restore converted elements to their original state
 */
export const restoreConvertedElements = (
  convertedElements: ConvertedElement[] | null | undefined
): void => {
  if (!convertedElements || !Array.isArray(convertedElements)) return;

  for (const item of convertedElements) {
    const element = document.querySelector<HTMLElement>(`[data-l-sticky-id="${item.id}"]`);
    if (!element) continue;

    for (const [property, original] of Object.entries(item.originalStyles || {})) {
      if (original.value) {
        element.style.setProperty(property, original.value, original.priority);
      } else {
        element.style.removeProperty(property);
      }
    }

    element.removeAttribute('data-l-sticky-id');
  }
};
