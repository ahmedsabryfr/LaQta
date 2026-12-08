import type { ImageFormat, OutputAction } from './common';

export interface ToastOptions {
  message: string;
  variant?: 'success' | 'error' | 'info' | 'warning';
  duration?: number;
}

export type FilenameKind =
  | 'breakpoint'
  | 'viewport'
  | 'fullpage-standard'
  | 'element'
  | 'region'
  | 'whatever-sequence'
  | 'whatever-combined'
  | 'section';

export interface FilenameConfig {
  kind: FilenameKind;
  title?: string;
  prefix?: string;
  imageFormat?: ImageFormat;
  scale?: number;
  breakpoint?: { width: number; height: number };
  segment?: number;
  totalSegments?: number;
  host?: string;
  width?: number;
  height?: number;
}

export interface FilenameResult {
  filename: string;
  mime: string;
}

export interface FormatMeta {
  fmt: 'png' | 'jpeg' | 'webp';
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
}

export interface ChromeDebuggerTarget {
  tabId?: number;
}

export interface ScreenshotData {
  base64: string;
  scrollY: number;
  step?: number;
  viewportHeight: number;
  tabId: number;
}

export interface CombineScreenshotsOptions {
  totalHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  imageFormat?: ImageFormat;
  scale?: number;
  /** Pixel region of each tile to keep (drops scrollbar gutters); scale is image px per CSS px. */
  crop?: { width: number; height: number; scale: number };
}

export interface DownloadImageOptions {
  outputAction?: OutputAction;
  tabId?: number;
  width?: number;
  height?: number;
  sourceCssWidth?: number;
  sourceCssHeight?: number;
  captureScale?: number;
  pageTitle?: string;
  domain?: string;
  url?: string;
}

export interface HighQualityScreenshotOptions {
  width?: number;
  height?: number;
  scale?: number;
  quality?: number;
  fullPage?: boolean;
  captureBeyondViewport?: boolean;
  clip?: {
    x: number;
    y: number;
    width: number;
    height: number;
    scale?: number;
  } | null;
  optimizeForSpeed?: boolean;
  imageFormat?: ImageFormat;
  delayMs?: number;
}

export interface DeviceMetrics {
  width: number;
  height: number;
  scale?: number;
  mobile?: boolean;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  scrollX: number;
  scrollY: number;
  devicePixelRatio: number;
}

export interface VisibleElement {
  tagName: string;
  id: string | null;
  className: string | null;
  index: number;
  rect: {
    top: number;
    left: number;
  };
}

export interface ConvertedInlineStyle {
  value: string;
  priority: string;
}

export interface ConvertedElement {
  id: string;
  originalStyles: Record<string, ConvertedInlineStyle>;
}
