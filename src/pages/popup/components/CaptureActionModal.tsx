import { useEffect, useMemo, useRef, useState } from 'react';
import useModalA11y from '@/ui/hooks/useModalA11y';
import type { RefObject } from 'react';
import type { OutputAction } from '@/types/common';

interface CaptureActionModalProps {
  captureType: 'viewport' | 'fullpage';
  defaultAction: OutputAction | null;
  isBusy?: boolean;
  onAction: (action: OutputAction, rememberAsDefault: boolean) => void;
  onCancel: () => void;
}

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
};

const CaptureActionModal = ({
  captureType,
  defaultAction,
  isBusy = false,
  onAction,
  onCancel,
}: CaptureActionModalProps) => {
  const downloadRef = useRef<HTMLButtonElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const actionRefs = useMemo<Record<OutputAction, RefObject<HTMLButtonElement | null>>>(
    () => ({ download: downloadRef, copy: copyRef, annotate: editRef }),
    []
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  useModalA11y({ open: true, dialogRef });

  const [focusedAction, setFocusedAction] = useState<OutputAction | null>(defaultAction);
  const [rememberAsDefault, setRememberAsDefault] = useState(false);

  useEffect(() => {
    setFocusedAction(defaultAction);
    setRememberAsDefault(false);
    if (defaultAction) {
      actionRefs[defaultAction]?.current?.focus();
    }
  }, [defaultAction, actionRefs]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }

      if (isBusy) return;

      if (event.key === 'Enter' && focusedAction) {
        event.preventDefault();
        onAction(focusedAction, rememberAsDefault);
      } else if (key === 'c') {
        event.preventDefault();
        onAction('copy', rememberAsDefault);
      } else if (key === 'e' || key === 'a') {
        event.preventDefault();
        onAction('annotate', rememberAsDefault);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [focusedAction, isBusy, onAction, onCancel, rememberAsDefault]);

  const title = useMemo(
    () => (captureType === 'viewport' ? 'Capture Viewport' : 'Capture Full Page'),
    [captureType]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Choose output action before capture.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            ref={actionRefs.download}
            type="button"
            disabled={isBusy}
            onClick={() => onAction('download', rememberAsDefault)}
            onFocus={() => setFocusedAction('download')}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Download
            <span className="block text-[11px] text-slate-500">Enter</span>
          </button>
          <button
            ref={actionRefs.copy}
            type="button"
            disabled={isBusy}
            onClick={() => onAction('copy', rememberAsDefault)}
            onFocus={() => setFocusedAction('copy')}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Copy
            <span className="block text-[11px] text-slate-500">C</span>
          </button>
          <button
            ref={actionRefs.annotate}
            type="button"
            disabled={isBusy}
            onClick={() => onAction('annotate', rememberAsDefault)}
            onFocus={() => setFocusedAction('annotate')}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Edit
            <span className="block text-[11px] text-slate-500">E</span>
          </button>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={rememberAsDefault}
            onChange={(event) => setRememberAsDefault(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-900"
          />
          <span>Remember this option for future Viewport and Full Page captures.</span>
        </label>

        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};

export default CaptureActionModal;
