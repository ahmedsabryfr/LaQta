import type { Breakpoint, ImageFormat, OutputAction, QualityPreset, Rect } from './common';
import type { LaqtaErrorPayload } from './errors';
import type {
  BackgroundMessageType,
  BackgroundMessageTypeValue,
  ContentMessageType,
} from '@/shared/messageTypes';

export interface CaptureOptions {
  /** Quality preset name; the background resolves device scales from it. Unset means the default preset. */
  qualityPreset?: QualityPreset;
  forceProceed?: boolean;
  /** Full page only: run the size check and stop, returning a warning or `{ preflight: 'clear' }`. */
  preflightOnly?: boolean;
  fullPageScale?: number;
  imageFormat?: ImageFormat;
  prefix?: string;
  delayMs?: number;
  outputAction?: OutputAction;
  allowEditInSelection?: boolean;
  breakpoints?: Breakpoint[];
  imageQuality?: number;
  quality?: number;
  convertSticky?: boolean;
  sectionId?: string;
  preselectedRegion?: Rect;
  autoAction?: OutputAction;
  notifyOnError?: boolean;
}

type CaptureRequest<T extends BackgroundMessageTypeValue, O = CaptureOptions> = {
  type: T;
  tabId: number;
  options?: O;
};

export type BackgroundMessage =
  | CaptureRequest<typeof BackgroundMessageType.CaptureBreakpoints>
  | CaptureRequest<typeof BackgroundMessageType.CaptureFullPageSequential>
  | CaptureRequest<typeof BackgroundMessageType.CaptureFullPageNative>
  | CaptureRequest<typeof BackgroundMessageType.CaptureFullPageBreakpoints>
  | CaptureRequest<typeof BackgroundMessageType.CaptureFullPageBreakpointsStandard>
  // Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
  // feature. See docs/architecture/messages.md#dormant-features.
  | CaptureRequest<typeof BackgroundMessageType.SelectAndCaptureSection>
  | { type: typeof BackgroundMessageType.SelectSection; tabId: number }
  | CaptureRequest<
      typeof BackgroundMessageType.CaptureSectionBreakpoints,
      CaptureOptions & { sectionId?: string }
    >
  | CaptureRequest<typeof BackgroundMessageType.CaptureViewport>
  | CaptureRequest<typeof BackgroundMessageType.CaptureElement>
  | CaptureRequest<
      typeof BackgroundMessageType.CaptureRegion,
      CaptureOptions & { preselectedRegion?: Rect }
    >
  | { type: typeof BackgroundMessageType.CancelCapture; tabId?: number }
  | { type: typeof BackgroundMessageType.GetCapturingState };

export type ContentMessage =
  | { type: typeof ContentMessageType.Flash }
  | {
      type: typeof ContentMessageType.ShowToast;
      message: string;
      variant?: string;
      duration?: number;
    }
  | { type: typeof ContentMessageType.SelectElementRect }
  | { type: typeof ContentMessageType.SelectAreaRect }
  | { type: typeof ContentMessageType.EditRegion; rect: Rect; allowEdit?: boolean }
  // Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
  // feature. See docs/architecture/messages.md#dormant-features.
  | { type: typeof ContentMessageType.SelectSectionElement }
  | { type: typeof ContentMessageType.ScrollUp; amount?: number; convertSticky?: boolean }
  | { type: typeof ContentMessageType.ScrollDown; amount?: number; convertSticky?: boolean }
  | { type: typeof ContentMessageType.ScrollToTop; convertSticky?: boolean }
  | { type: typeof ContentMessageType.ScrollToBottom; convertSticky?: boolean }
  | { type: typeof ContentMessageType.ConvertStickyElements }
  | { type: typeof ContentMessageType.RestoreStickyElements; convertedElements?: unknown[] }
  | { type: typeof ContentMessageType.ClearSelectionOverlays }
  | { type: typeof ContentMessageType.GetScrollPosition }
  | { type: typeof ContentMessageType.GetVisibleElements }
  | { type: typeof ContentMessageType.ScrollToFirstVisible; elements: unknown[] }
  | { type: typeof ContentMessageType.FindMarkedSection }
  | { type: typeof ContentMessageType.ScrollToMarkedSection }
  | { type: typeof ContentMessageType.ClearSectionMarker }
  | { type: typeof ContentMessageType.GetPageMetrics }
  | { type: typeof ContentMessageType.GetHeaderInfo };

export interface MessageResponse<T = unknown> {
  ok: boolean;
  error?: string | LaqtaErrorPayload;
  result?: T;
  cancelled?: boolean;
  reason?: string;
}

export interface SelectionResult {
  rect: Rect;
  action: OutputAction;
}

export interface SectionData {
  sectionId: string;
  selector: string;
}
