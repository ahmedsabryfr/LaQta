// Content script utilities

declare global {
  interface Window {
    __laqtaContentInjected?: boolean;
  }
}

const NAV_KEYWORDS = ['nav', 'navbar', 'topbar', 'menu', 'toolbar', 'header', 'masthead'];

/**
 * Check if element is a LaQta overlay element
 */
export const isLaqtaElement = (el: Element | null | undefined) => {
  if (!el) return false;
  const id = (el.id || '').toLowerCase();
  const className = (typeof el.className === 'string' ? el.className : '').toLowerCase();
  if (id.includes('l-toast') || id.includes('laqta')) return true;
  if (className.includes('laqta')) return true;
  const { dataset } = el as HTMLElement;
  if (dataset && (dataset.laqta === 'true' || dataset.lOverlay === 'true')) return true;
  return false;
};

/**
 * Build a selector hint for an element
 */
export const buildSelectorHint = (el: Element | null | undefined) => {
  if (!el) return null;
  if (el.id) return `#${el.id}`;
  if (typeof el.className === 'string' && el.className.trim()) {
    const firstClass = el.className.trim().split(/\s+/)[0];
    if (firstClass) {
      return `${el.tagName.toLowerCase()}.${firstClass}`;
    }
  }
  return el.tagName ? el.tagName.toLowerCase() : null;
};

/**
 * Detect fixed/sticky header elements on the page
 */
export const detectFixedHeader = () => {
  try {
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
    const points = [
      [Math.round(viewportWidth / 2), 0],
      [Math.round(viewportWidth / 2), 12],
      [24, 12],
      [viewportWidth - 24, 12],
    ];
    const inspected = new Set<Element>();

    const inspectCandidate = (node: Element | null) => {
      let el = node;
      while (el && el !== document.documentElement) {
        if (inspected.has(el)) return null;
        inspected.add(el);

        if (isLaqtaElement(el)) return null;

        const style = window.getComputedStyle(el);
        if (!style) {
          el = el.parentElement;
          continue;
        }

        if (!['fixed', 'sticky'].includes(style.position)) {
          el = el.parentElement;
          continue;
        }

        const rect = el.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top > 220) return null;
        if (rect.height < 32 || rect.height > (window.innerHeight || 0) * 0.6) return null;
        if (rect.width < viewportWidth * 0.4) return null;

        const label =
          `${el.tagName || ''} ${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`.toLowerCase();
        const isSemanticHeader = ['header', 'nav'].includes((el.tagName || '').toLowerCase());
        const matchesKeyword = NAV_KEYWORDS.some((keyword) => label.includes(keyword));

        if (!isSemanticHeader && !matchesKeyword) {
          el = el.parentElement;
          continue;
        }

        return {
          height: rect.height,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
          selector: buildSelectorHint(el),
          tagName: el.tagName ? el.tagName.toLowerCase() : null,
          id: el.id || null,
          className: typeof el.className === 'string' ? el.className : null,
        };
      }
      return null;
    };

    for (const point of points) {
      const [x, y] = point;
      const elements = document.elementsFromPoint(x, y) || [];
      for (const el of elements) {
        const candidate = inspectCandidate(el);
        if (candidate) {
          return candidate;
        }
      }
    }
  } catch (error) {
    console.warn('Header detection error:', error);
  }

  return { height: 0, selector: null };
};
