import { useEffect, useRef } from 'react';
import useModalA11y from '@/ui/hooks/useModalA11y';
import { Icon } from '@iconify/react/offline';
import {
  formatShortcutKeys,
  hasUnsetShortcuts,
  openShortcutSettings,
  spokenKey,
  type CaptureShortcut,
} from '@/ui/lib/shortcuts';
import ShortcutsNotSetNotice from './ShortcutsNotSetNotice';

interface ShortcutSettingsModalProps {
  open: boolean;
  enabled: boolean;
  /** Chrome's current bindings; `null` until the first read finishes. */
  shortcuts: CaptureShortcut[] | null;
  onClose: () => void;
  onToggleEnabled: (enabled: boolean) => void;
}

const ShortcutSettingsModal = ({
  open,
  enabled,
  shortcuts,
  onClose,
  onToggleEnabled,
}: ShortcutSettingsModalProps) => {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, open]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useModalA11y({ open, dialogRef });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/45" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-settings-title"
        className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="shortcut-settings-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Shortcuts
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Change keys in Chrome settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close shortcuts"
          >
            <Icon icon="mdi:close" width="20" height="20" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
            <div className="flex-1">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Enable keyboard shortcuts
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Escape still works for cancel and close.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Enable keyboard shortcuts"
              aria-checked={enabled}
              onClick={() => onToggleEnabled(!enabled)}
              className={`toggle-premium ${enabled ? 'toggle-premium-active' : ''}`}
            >
              <span className="toggle-premium-thumb" />
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-slate-900">
            <ul
              className="divide-y divide-slate-200 dark:divide-slate-700"
              aria-label="Capture shortcuts"
            >
              {(shortcuts ?? []).map((shortcut) => (
                <li key={shortcut.name} className="flex items-center justify-between gap-3 py-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {shortcut.label}
                  </span>
                  {shortcut.keys.length > 0 ? (
                    <kbd
                      aria-label={shortcut.keys.map(spokenKey).join(' + ')}
                      className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {formatShortcutKeys(shortcut.keys)}
                    </kbd>
                  ) : (
                    <span className="shrink-0 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
                      Not set
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {shortcuts === null && (
              <p className="py-3 text-xs text-slate-600 dark:text-slate-400">Loading...</p>
            )}
            {shortcuts !== null && shortcuts.length === 0 && (
              <p className="py-3 text-xs text-amber-700 dark:text-amber-400">
                Couldn&apos;t read current bindings. Open Chrome settings to manage them.
              </p>
            )}
          </div>
          {hasUnsetShortcuts(shortcuts) && <ShortcutsNotSetNotice withAction={false} />}
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={openShortcutSettings}
            className="btn btn-primary flex items-center justify-center gap-2"
          >
            <Icon icon="mdi:open-in-new" width="18" height="18" />
            {hasUnsetShortcuts(shortcuts)
              ? 'Set shortcuts in Chrome'
              : 'Open Chrome Shortcut Settings'}
          </button>
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Chrome shows all extensions there. Find LaQta in the list.
          </p>
        </div>
      </div>
    </div>
  );
};

export default ShortcutSettingsModal;
