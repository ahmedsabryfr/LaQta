// What the full-page warning's buttons do. Kept out of the component so it can be unit tested.
import type { OutputAction, ToastVariant } from '@/types/common';
import type { FullPageCaptureWarning } from '@/types/capture';

export interface PendingFullPageWarning {
  warning: FullPageCaptureWarning;
  captureType: 'single' | 'breakpoint';
  outputAction: OutputAction;
}

export interface FullPageWarningRetryDeps {
  handleWhateverCapture: (
    outputAction?: OutputAction,
    forceProceed?: boolean,
    preferStandard?: boolean
  ) => Promise<FullPageCaptureWarning | null>;
  handleFullPageAllCapture: (
    forceProceed?: boolean,
    preferStandard?: boolean
  ) => Promise<FullPageCaptureWarning | null>;
  showToast: (message: string, variant?: ToastVariant, options?: { duration?: number }) => unknown;
  setPendingFullPageWarning: (pending: PendingFullPageWarning | null) => void;
}

export const STILL_TOO_LARGE_MESSAGE = 'LaQta could not capture this page: it is still too large.';

/**
 * "Proceed anyway": retry on the path that produced the warning with the size check skipped.
 * A retry must end in a capture, an error the capture reports itself, or this message.
 */
export const proceedWithWarning = async (
  context: PendingFullPageWarning,
  deps: FullPageWarningRetryDeps
): Promise<void> => {
  const fromStandard = context.warning.source === 'standard';
  const warning =
    context.captureType === 'single'
      ? await deps.handleWhateverCapture(context.outputAction, true, fromStandard)
      : await deps.handleFullPageAllCapture(true, fromStandard);

  if (warning) {
    deps.showToast(STILL_TOO_LARGE_MESSAGE, 'error', { duration: 4500 });
  }
};

/**
 * "Use standard" (single high-quality captures only; breakpoint widths need the debugger).
 * If the page is too large for the standard path too, ask again with that path's warning.
 */
export const switchToStandardFromWarning = async (
  context: PendingFullPageWarning,
  deps: FullPageWarningRetryDeps
): Promise<void> => {
  const warning = await deps.handleWhateverCapture(context.outputAction, false, true);
  if (warning) {
    deps.setPendingFullPageWarning({ ...context, warning });
  }
};
