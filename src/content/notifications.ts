// Notification and visual feedback utilities

import type { ToastOptions } from '@/types/background';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';

const toastStyles: Record<ToastVariant, { bg: string; color: string }> = {
  success: { bg: 'rgba(16, 185, 129, 0.94)', color: '#ffffff' },
  error: { bg: 'rgba(239, 68, 68, 0.94)', color: '#ffffff' },
  warning: { bg: 'rgba(251, 191, 36, 0.95)', color: '#1f2937' },
  info: { bg: 'rgba(15, 23, 42, 0.94)', color: '#f8fafc' },
};

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Show a flash overlay to indicate a capture is happening
 */
export const flash = (): void => {
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(255,255,255,0.3)',
    backdropFilter: 'blur(0.5px)',
    zIndex: '2147483647',
    pointerEvents: 'none',
    transition: 'opacity 160ms ease-out',
    opacity: '1',
  });
  document.documentElement.appendChild(el);
  requestAnimationFrame(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  });
};

/**
 * Show a toast notification
 */
export const showToast = ({ message, variant = 'info', duration = 2600 }: ToastOptions): void => {
  if (!message) return;
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  const existing = document.getElementById('l-toast');
  if (existing) existing.remove();

  const palette = toastStyles[variant as ToastVariant] || toastStyles.info;

  const toast = document.createElement('div');
  toast.id = 'l-toast';
  Object.assign(toast.style, {
    position: 'fixed',
    top: '1rem',
    left: '1rem',
    background: palette.bg,
    color: palette.color,
    padding: '10px 16px',
    borderRadius: '9999px',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    fontSize: '13px',
    fontWeight: '600',
    letterSpacing: '0.01em',
    boxShadow: '0 12px 35px rgba(15,23,42,0.35)',
    zIndex: '2147483647',
    opacity: '0',
    transition: 'opacity 160ms ease-out, transform 160ms ease-out',
    pointerEvents: 'none',
    maxWidth: '80vw',
    textAlign: 'center',
  });
  toast.textContent = message;

  document.documentElement.appendChild(toast);
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translate(0, 0)';
  });

  toastTimer = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translate(0, -10px)';
    setTimeout(() => toast.remove(), 200);
  }, duration);
};
