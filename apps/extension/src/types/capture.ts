import type { CaptureOptions } from './messages';

export interface CaptureRequest {
  tabId: number;
  options?: CaptureOptions;
}

/** Which full-page capture path produced a size warning. */
export type FullPageWarningSource = 'standard' | 'high-quality';

export interface FullPageCaptureWarning {
  kind: 'full-page-warning';
  /** Set by the popup: the standard (native) or high-quality (debugger) path. */
  source?: FullPageWarningSource;
  totalHeight: number;
  estimatedWidth: number;
  estimatedHeight: number;
  estimatedMegapixels: number;
  captureScale: number;
  preferredCaptureScale?: number;
  wasScaleAdjusted?: boolean;
  breakpoint?: {
    width: number;
    height: number;
  };
}

/** Returned instead of capturing when a request only asked for the size check. */
export interface FullPageCapturePreflightResult {
  preflight: 'clear';
}
