import type { CaptureOptions } from './messages';

export interface CaptureRequest {
  tabId: number;
  options?: CaptureOptions;
}

export interface FullPageCaptureWarning {
  kind: 'full-page-warning';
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
