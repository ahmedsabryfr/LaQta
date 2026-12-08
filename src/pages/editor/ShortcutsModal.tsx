import { useRef } from 'react';
import { X } from 'lucide-react';
import useModalA11y from '@/ui/hooks/useModalA11y';
import { SHORTCUT_SECTIONS } from './utils/shortcutList';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ShortcutsModal = ({ isOpen, onClose }: ShortcutsModalProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  // Escape is handled by the editor's keyboard shortcuts.
  useModalA11y({ open: isOpen, dialogRef });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-shortcuts-title"
        className="mx-4 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="editor-shortcuts-title" className="text-lg font-semibold">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid gap-x-8 gap-y-5 text-sm sm:grid-cols-2">
          {SHORTCUT_SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                {section.title}
              </h3>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                {section.rows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 py-1.5">
                    <dt className="text-slate-700 dark:text-slate-300">{row.label}</dt>
                    <dd>
                      <kbd className="rounded bg-slate-100 px-2 py-0.5 font-sans text-xs font-medium whitespace-nowrap text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {row.keys}
                      </kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ShortcutsModal;
