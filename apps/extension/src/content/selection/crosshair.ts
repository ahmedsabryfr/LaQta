// Custom crosshair overlay — replaces the native CSS crosshair cursor.
//
// Renders four line segments radiating from the cursor with a small center gap,
// plus a center dot. Each segment uses a white fill with a thin black shadow halo
// so the crosshair is always visible regardless of page background color:
//   - white center line  → visible on dark backgrounds
//   - black shadow halo  → visible on light backgrounds

const GAP = 5; // px each side of center

const SEGMENT_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'fixed',
  pointerEvents: 'none',
  background: 'rgba(255,255,255,0.95)',
  boxShadow: '0 0 0 0.5px rgba(0,0,0,0.85)',
  zIndex: '2147483647',
};

export interface CrosshairControl {
  update(x: number, y: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

export const createCrosshair = (container: HTMLElement): CrosshairControl => {
  const wrapper = document.createElement('div');
  Object.assign(wrapper.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '2147483647',
    display: 'none', // hidden until first update+setVisible call
  });

  const top = document.createElement('div');
  const bottom = document.createElement('div');
  const left = document.createElement('div');
  const right = document.createElement('div');
  const dot = document.createElement('div');

  Object.assign(top.style, SEGMENT_STYLE, { width: '1px' });
  Object.assign(bottom.style, SEGMENT_STYLE, { width: '1px' });
  Object.assign(left.style, SEGMENT_STYLE, { height: '1px' });
  Object.assign(right.style, SEGMENT_STYLE, { height: '1px' });
  Object.assign(dot.style, SEGMENT_STYLE, {
    width: '4px',
    height: '4px',
    borderRadius: '50%',
  });

  wrapper.append(top, bottom, left, right, dot);
  container.appendChild(wrapper);

  const update = (x: number, y: number): void => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const xPx = Math.round(x);
    const yPx = Math.round(y);

    // Vertical top: from viewport top to (y - GAP)
    Object.assign(top.style, {
      left: `${xPx}px`,
      top: '0px',
      height: `${Math.max(0, yPx - GAP)}px`,
    });

    // Vertical bottom: from (y + GAP) to viewport bottom
    Object.assign(bottom.style, {
      left: `${xPx}px`,
      top: `${yPx + GAP}px`,
      height: `${Math.max(0, vh - yPx - GAP)}px`,
    });

    // Horizontal left: from viewport left to (x - GAP)
    Object.assign(left.style, {
      top: `${yPx}px`,
      left: '0px',
      width: `${Math.max(0, xPx - GAP)}px`,
    });

    // Horizontal right: from (x + GAP) to viewport right
    Object.assign(right.style, {
      top: `${yPx}px`,
      left: `${xPx + GAP}px`,
      width: `${Math.max(0, vw - xPx - GAP)}px`,
    });

    // Center dot centered on cursor
    Object.assign(dot.style, {
      left: `${xPx - 2}px`,
      top: `${yPx - 2}px`,
    });
  };

  const setVisible = (visible: boolean): void => {
    wrapper.style.display = visible ? '' : 'none';
  };

  const destroy = (): void => {
    wrapper.remove();
  };

  return { update, setVisible, destroy };
};
