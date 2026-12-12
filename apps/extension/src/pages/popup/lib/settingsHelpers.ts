import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { buildFilename, sanitizeFilenamePart } from '@/shared/filenameBuilder';
import type { ImageFormat, OutputAction } from '@/types/common';

/* ---------- After a capture ---------- */

export type AfterCaptureChoice = 'ask' | OutputAction;

export const AFTER_CAPTURE_OPTIONS: ReadonlyArray<{ value: AfterCaptureChoice; label: string }> = [
  { value: 'ask', label: 'Ask' },
  { value: 'download', label: 'Download' },
  { value: 'copy', label: 'Copy' },
  { value: 'annotate', label: 'Edit' },
];

/** `singleCaptureDefaultAction` (null = ask every time) to the segmented control value. */
export const actionToAfterCapture = (action: OutputAction | null | undefined): AfterCaptureChoice =>
  action ?? 'ask';

/** The segmented control value back to `singleCaptureDefaultAction`. */
export const afterCaptureToAction = (choice: AfterCaptureChoice): OutputAction | null =>
  choice === 'ask' ? null : choice;

/* ---------- Capture delay ---------- */

export const DELAY_MIN_MS = 0;
export const DELAY_MAX_MS = 3000;
export const DELAY_STEP_MS = 100;
export const DELAY_COMMIT_WAIT_MS = 300;

/** `400 ms`, `1.2 s`, `3 s`. */
export const formatDelay = (ms: number): string => {
  if (ms < 1000) return `${ms} ms`;
  const seconds = ms / 1000;
  return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} s`;
};

/** Spoken form for `aria-valuetext`: `400 milliseconds`, `1.2 seconds`. */
export const formatDelaySpoken = (ms: number): string => {
  if (ms < 1000) return `${ms} milliseconds`;
  const seconds = ms / 1000;
  const text = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1);
  return `${text} ${seconds === 1 ? 'second' : 'seconds'}`;
};

export interface DebouncedCommit<T> {
  /** Remember the latest value and commit it once the input has been quiet for the wait time. */
  schedule: (value: T) => void;
  /** Commit the pending value now (blur, unmount). Does nothing when nothing is pending. */
  flush: () => void;
  cancel: () => void;
}

/**
 * Trailing debounce for saving a value that changes in bursts (arrow keys, dragging). Unlike
 * a mouse-up handler it also covers keyboard changes, and `flush` saves on blur.
 */
export const createDebouncedCommit = <T>(
  commit: (value: T) => void,
  waitMs: number
): DebouncedCommit<T> => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { value: T } | null = null;

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending) {
      const { value } = pending;
      pending = null;
      commit(value);
    }
  };

  return {
    schedule: (value) => {
      pending = { value };
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, waitMs);
    },
    flush,
    cancel: () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
};

/* ---------- Format hint ---------- */

export const formatHint = (format: ImageFormat): string =>
  format === 'png'
    ? 'Lossless. Largest files, sharpest text.'
    : `Smaller files. Saved at quality ${DEFAULT_IMAGE_QUALITY}.`;

/* ---------- Filename preview ---------- */

export const PREVIEW_PAGE_TITLE = 'Example Domain';

export interface FilenamePreview {
  /** The sanitized prefix with its separator (`client_`), or an empty string. */
  prefix: string;
  /** The rest of the name, from the page title to the extension. */
  rest: string;
  filename: string;
}

/** Builds the file name the next viewport capture would get, with the real filename builder. */
export const buildFilenamePreview = (prefix: string, format: ImageFormat): FilenamePreview => {
  const { filename } = buildFilename({
    kind: 'viewport',
    title: PREVIEW_PAGE_TITLE,
    prefix,
    imageFormat: format,
  });
  const safePrefix = sanitizeFilenamePart(prefix);
  const prefixPart = safePrefix && filename.startsWith(`${safePrefix}_`) ? `${safePrefix}_` : '';
  return { prefix: prefixPart, rest: filename.slice(prefixPart.length), filename };
};
