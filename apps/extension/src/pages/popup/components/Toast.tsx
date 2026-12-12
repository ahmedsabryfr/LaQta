import { useEffect } from 'react';
import useUIStore from '../../../store/uiStore';

const variantClasses = {
  success: 'bg-emerald-500 text-white',
  error: 'bg-rose-500 text-white',
  warning: 'bg-amber-500 text-slate-900',
  info: 'border border-sky-300 bg-sky-700 text-white',
};

const dismissClasses = {
  success: 'text-white/80 hover:text-white',
  error: 'text-white/80 hover:text-white',
  warning: 'text-slate-800/70 hover:text-slate-950',
  info: 'text-sky-100/90 hover:text-white',
};

const Toast = () => {
  const toast = useUIStore((state) => state.ui.toast);
  const hideToast = useUIStore((state) => state.hideToast);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => hideToast(toast.id), toast.duration);
    return () => clearTimeout(timer);
  }, [toast, hideToast]);

  if (!toast) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex justify-center px-4 pointer-events-none">
      <div
        className={`pointer-events-auto min-w-[220px] max-w-[420px] rounded-xl px-4 py-3 shadow-xl flex items-center gap-3 text-sm font-medium ${variantClasses[toast.variant] || variantClasses.info}`}
      >
        <span className="flex-1">{toast.message}</span>
        <button
          type="button"
          onClick={() => hideToast(toast.id)}
          className={dismissClasses[toast.variant] || dismissClasses.info}
          aria-label="Dismiss notification"
        >
          ×
        </button>
      </div>
    </div>
  );
};

export default Toast;
