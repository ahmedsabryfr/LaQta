import { useEffect, useId, useRef } from 'react';
import useModalA11y from '@/ui/hooks/useModalA11y';
import type { FullPageCaptureWarning } from '@/types/capture';

interface FullPageWarningModalProps {
  warning: FullPageCaptureWarning;
  isBusy?: boolean;
  onProceed: () => void;
  /** Shown only for high-quality warnings; omit it where the standard path cannot help. */
  onUseStandard?: () => void;
  onCancel: () => void;
}

const FullPageWarningModal = ({
  warning,
  isBusy = false,
  onProceed,
  onUseStandard,
  onCancel,
}: FullPageWarningModalProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const proceedRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useModalA11y({ open: true, dialogRef });

  // The scrollable details come first in the DOM; start on the button that Enter triggers.
  useEffect(() => {
    proceedRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }

      if (isBusy) return;

      if (event.key === 'Enter') {
        event.preventDefault();
        onProceed();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isBusy, onCancel, onProceed]);

  const breakpointLabel = warning.breakpoint
    ? `${warning.breakpoint.width} x ${warning.breakpoint.height}`
    : null;
  const isHighQuality = warning.source !== 'standard';
  // A warning from the standard path is already as light as it gets: no "Use standard".
  const showUseStandard = isHighQuality && Boolean(onUseStandard);
  const estimatedMemoryMb = Math.round(
    (warning.estimatedWidth * warning.estimatedHeight * 4) / 1024 / 1024
  );

  return (
    // The popup is only as tall as its main view (~415px), so the dialog is capped at the
    // overlay's height: the details scroll and the buttons stay pinned at the bottom.
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="flex max-h-full w-full max-w-lg flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <h3
          id={titleId}
          className="shrink-0 px-4 pt-4 text-base font-semibold text-slate-900 dark:text-slate-100"
        >
          {isHighQuality ? 'Large High-Quality Full-Page Capture' : 'Very large full-page capture'}
        </h3>

        {/* Focusable so keyboard users can scroll it when the popup is too short. */}
        <div
          tabIndex={0}
          aria-label="Capture details"
          className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-3 [scrollbar-width:thin] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
        >
          <p id={descriptionId} className="text-sm text-slate-600 dark:text-slate-300">
            This page is very large. Stitching it can be slow, use a lot of memory, or fail before
            the image is assembled.
          </p>

          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
            <div className="font-semibold">
              {warning.estimatedWidth.toLocaleString()} x {warning.estimatedHeight.toLocaleString()}{' '}
              px ({warning.estimatedMegapixels.toFixed(1)} MP at ~{warning.captureScale}x)
            </div>
            {warning.wasScaleAdjusted && warning.preferredCaptureScale ? (
              <div className="mt-0.5 text-xs opacity-80">
                Adjusted from ~{warning.preferredCaptureScale}x for this page size.
              </div>
            ) : null}
            <div className="mt-0.5 text-xs opacity-80">
              Canvas memory ~{estimatedMemoryMb.toLocaleString()} MB (the file is usually smaller).
              Page height {warning.totalHeight.toLocaleString()} px
              {breakpointLabel ? `, breakpoint ${breakpointLabel}` : ''}.
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {showUseStandard
              ? 'Standard full-page is faster and lighter. Cancel to change settings first.'
              : 'Cancel to change settings first.'}
          </p>
        </div>

        <div
          className={`grid shrink-0 ${showUseStandard ? 'grid-cols-3' : 'grid-cols-2'} gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-700`}
        >
          <button
            ref={proceedRef}
            type="button"
            disabled={isBusy}
            onClick={onProceed}
            className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:focus-visible:ring-offset-slate-900"
          >
            Proceed anyway
          </button>
          {showUseStandard ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onUseStandard}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Use standard
            </button>
          ) : null}
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default FullPageWarningModal;
