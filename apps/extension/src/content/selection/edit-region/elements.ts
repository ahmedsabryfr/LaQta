// Builds the static DOM of the region editor: overlay, selection box, guides layer and size HUD.

export interface OverlayElements {
  overlay: HTMLDivElement;
  box: HTMLDivElement;
  guidesLayer: HTMLDivElement;
  hud: HTMLDivElement;
  hudMetrics: HTMLDivElement;
}

export const createOverlayElements = (): OverlayElements => {
  const overlay = document.createElement('div');
  overlay.id = 'l-edit-overlay';
  overlay.dataset.lOverlay = 'true';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    cursor: 'default',
    touchAction: 'none',
    userSelect: 'none',
  });

  const box = document.createElement('div');
  box.dataset.lOverlay = 'true';
  Object.assign(box.style, {
    position: 'absolute',
    border: '1.5px solid #6366f1',
    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.48)',
    background: 'linear-gradient(180deg, rgba(129,140,248,0.16), rgba(99,102,241,0.08))',
    boxSizing: 'border-box',
    borderRadius: '12px',
    pointerEvents: 'auto',
    transition: 'border-color 120ms ease, box-shadow 120ms ease',
  });

  const guidesLayer = document.createElement('div');
  guidesLayer.dataset.lOverlay = 'true';
  Object.assign(guidesLayer.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '9',
    pointerEvents: 'none',
  });

  const hud = document.createElement('div');
  hud.dataset.lOverlay = 'true';
  Object.assign(hud.style, {
    position: 'fixed',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    padding: '10px 12px',
    minWidth: '132px',
    background: 'rgba(15, 23, 42, 0.9)',
    color: '#f8fafc',
    border: '1px solid rgba(148, 163, 184, 0.28)',
    borderRadius: '14px',
    boxShadow: '0 18px 48px rgba(2, 6, 23, 0.34)',
    backdropFilter: 'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    pointerEvents: 'none',
    zIndex: '12',
  });

  const hudMetrics = document.createElement('div');
  Object.assign(hudMetrics.style, {
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: '12px',
    fontWeight: '600',
    lineHeight: '1.35',
    letterSpacing: '0.02em',
    color: '#e2e8f0',
  });

  hud.append(hudMetrics);

  return { overlay, box, guidesLayer, hud, hudMetrics };
};
