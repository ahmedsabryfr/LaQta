// A short status message at the bottom of the canvas, optionally with one action such as Undo.
import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react';
import type { ToastNotification } from './types';

const ICONS = {
  success: { Icon: CheckCircle2, className: 'text-emerald-400 dark:text-emerald-600' },
  info: { Icon: Info, className: 'text-indigo-300 dark:text-indigo-600' },
  warning: { Icon: TriangleAlert, className: 'text-amber-400 dark:text-amber-600' },
  error: { Icon: XCircle, className: 'text-red-400 dark:text-red-600' },
} as const;

const Toast = ({ toast }: { toast: ToastNotification | null }) => {
  if (!toast) return null;
  const { Icon, className } = ICONS[toast.type] ?? ICONS.info;
  return (
    <div
      key={toast.id}
      role={toast.type === 'error' ? 'alert' : 'status'}
      className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 py-2.5 pr-2.5 pl-3.5 text-sm font-medium text-white shadow-xl dark:bg-slate-100 dark:text-slate-900"
    >
      <Icon className={`h-4 w-4 shrink-0 ${className}`} aria-hidden="true" />
      <span className={toast.action ? '' : 'pr-1'}>{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={toast.action.onClick}
          className="rounded-lg px-2.5 py-1 text-sm font-semibold text-indigo-300 hover:bg-white/10 dark:text-indigo-700 dark:hover:bg-slate-900/10"
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
};

export default Toast;
