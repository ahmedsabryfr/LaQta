export interface Breakpoint {
  width: number;
  height: number;
  label?: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ImageFormat = 'png' | 'jpeg' | 'webp';
export type QualityPreset = 'standard' | 'good' | 'super';
export type ToastVariant = 'info' | 'success' | 'error' | 'warning';
/**
 * What happens to a finished capture. `'annotate'` opens the editor; the value keeps its
 * old name because it is stored in settings (`singleCaptureDefaultAction`).
 */
export type OutputAction = 'download' | 'copy' | 'annotate';

export interface Toast {
  id: number;
  message: string;
  variant: ToastVariant;
  duration: number;
}
