// Result types shared by the capture flows.

import type { FullPageCaptureWarning } from '@/types/capture';

export interface CaptureWhateverSequenceResult {
  screenshotCount: number;
  totalHeight: number;
  viewportHeight: number;
  viewportWidth: number;
  captureScale: number;
  preferredCaptureScale: number;
  outputWidth: number;
  outputHeight: number;
  filename: string;
  combined: boolean;
}

export interface CaptureFullPageWarningResult {
  warning: FullPageCaptureWarning;
}
