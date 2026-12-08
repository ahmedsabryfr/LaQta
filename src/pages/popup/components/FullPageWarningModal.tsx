import { useEffect, useRef } from 'react';
import useModalA11y from '@/ui/hooks/useModalA11y';
import type { FullPageCaptureWarning } from '@/types/capture';

interface FullPageWarningModalProps {
  warning: FullPageCaptureWarning;
  isBusy?: boolean;
  onProceed: () => void;
  onUseStandard: () => void;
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
  useModalA11y({ open: true, dialogRef });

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
  const estimatedMemoryMb = Math.round(
    (warning.estimatedWidth * warning.estimatedHeight * 4) / 1024 / 1024
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Large full-page capture warning"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Large High-Quality Full-Page Capture
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          High-quality full-page capture scrolls the page, captures multiple slices, then stitches
          them into one large image. On unusually large pages this can take longer, use much more
          memory, or fail before the final image is assembled.
        </p>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          <div className="font-semibold">Estimated stitched render</div>
          <div className="mt-1">
            {warning.estimatedWidth.toLocaleString()} x {warning.estimatedHeight.toLocaleString()}{' '}
            px ({warning.estimatedMegapixels.toFixed(1)} MP at ~{warning.captureScale}x)
          </div>
          {warning.wasScaleAdjusted && warning.preferredCaptureScale ? (
            <div className="mt-1 text-xs opacity-80">
              Adjusted from ~{warning.preferredCaptureScale}x for this page size.
            </div>
          ) : null}
          <div className="mt-1 text-xs opacity-80">
            Estimated canvas memory: ~{estimatedMemoryMb.toLocaleString()} MB. Final file size will
            usually be smaller.
          </div>
          <div className="mt-1 text-xs opacity-80">
            Page height: {warning.totalHeight.toLocaleString()} px
            {breakpointLabel ? `, breakpoint: ${breakpointLabel}` : ''}
          </div>
        </div>

        <ul className="mt-4 space-y-1 text-sm text-slate-600 dark:text-slate-300">
          <li>Proceed anyway if you want the sharpest stitched output.</li>
          <li>Use standard full-page if you prefer a faster, lighter stitched capture.</li>
          <li>Cancel if you want to adjust settings first.</li>
        </ul>

        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={onProceed}
            className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Proceed anyway
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onUseStandard}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Use standard
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default FullPageWarningModal;
