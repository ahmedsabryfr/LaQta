/**
 * Single source of truth for every `type` discriminant sent over
 * `chrome.runtime.sendMessage` / `chrome.tabs.sendMessage` inside LaQta.
 *
 * Always reference these constants instead of string literals. The wire values
 * are only ever compared against each other (all senders and receivers ship in
 * the same bundle), so they can be renamed freely. Settings messages live in
 * `@/shared/settings/messages`.
 *
 * See docs/architecture/messages.md for the full protocol table.
 */

/** Messages sent to the background service worker (popup, editor, content script). */
export const BackgroundMessageType = {
  /** Capture every configured breakpoint of the page (captureAll). */
  CaptureBreakpoints: 'capture/breakpoints',
  /** Capture the full page with the sequential scroll-and-stitch strategy. */
  CaptureFullPageSequential: 'capture/fullPageSequential',
  /** Capture the full page by scrolling and stitching `captureVisibleTab` tiles (no debugger). */
  CaptureFullPageNative: 'capture/fullPageNative',
  /** High-quality full-page capture at every breakpoint width. */
  CaptureFullPageBreakpoints: 'capture/fullPageBreakpoints',
  /** Standard (non-debugger) full-page capture per breakpoint; always answers with an error asking for high-quality mode. */
  CaptureFullPageBreakpointsStandard: 'capture/fullPageBreakpointsStandard',
  /** Capture only the currently visible viewport. */
  CaptureViewport: 'capture/viewport',
  /** Let the user pick an element on the page, then capture it. */
  CaptureElement: 'capture/element',
  /** Let the user draw or re-edit a region on the page, then capture it. */
  CaptureRegion: 'capture/region',
  /** Cancel the active capture operation of a tab (also sent by the content script on Escape). */
  CancelCapture: 'capture/cancel',
  /**
   * Broadcast to extension pages with tile progress of a running capture (the background handler ignores it).
   * Dormant: nothing sends or reads capture progress; kept on purpose for a possible future
   * progress UI. See docs/architecture/messages.md#dormant-features.
   */
  CaptureProgress: 'capture/progress',
  /**
   * Let the user pick a section element, then capture it at every breakpoint.
   * Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
   * feature. See docs/architecture/messages.md#dormant-features.
   */
  SelectAndCaptureSection: 'section/selectAndCapture',
  /**
   * Let the user pick a section element and return its id and selector.
   * Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
   * feature. See docs/architecture/messages.md#dormant-features.
   */
  SelectSection: 'section/select',
  /**
   * Capture an already-marked section at every breakpoint.
   * Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
   * feature. See docs/architecture/messages.md#dormant-features.
   */
  CaptureSectionBreakpoints: 'section/captureBreakpoints',
  /** Ask whether any tab currently has an active capture operation. */
  GetCapturingState: 'state/getCapturing',
} as const;

/** Messages sent by the background / popup to the content script of a tab. */
export const ContentMessageType = {
  /** Flash the screen as capture feedback. */
  Flash: 'content/flash',
  /** Scroll down by `amount` px, optionally converting sticky elements first. */
  ScrollDown: 'content/scrollDown',
  /** Scroll up by `amount` px, optionally converting sticky elements first. */
  ScrollUp: 'content/scrollUp',
  /** Scroll to the top of the page, optionally converting sticky elements first. */
  ScrollToTop: 'content/scrollToTop',
  /** Scroll to the bottom of the page, optionally converting sticky elements first. */
  ScrollToBottom: 'content/scrollToBottom',
  /** Convert fixed/sticky elements to absolute positioning so they do not repeat in stitched captures. */
  ConvertStickyElements: 'content/convertSticky',
  /** Restore every element changed by ConvertStickyElements (plus an explicit list). */
  RestoreStickyElements: 'content/restoreSticky',
  /** Remove any selection overlays from the page. */
  ClearSelectionOverlays: 'content/clearSelectionOverlays',
  /** Return the current window scroll position. */
  GetScrollPosition: 'content/getScrollPosition',
  /** Return the elements currently visible in the viewport. */
  GetVisibleElements: 'content/getVisibleElements',
  /** Scroll so the first element of a previously recorded list is visible. */
  ScrollToFirstVisible: 'content/scrollToFirstVisible',
  /** Show an in-page toast notification. */
  ShowToast: 'content/showToast',
  /** Locate the section marked by section selection. */
  FindMarkedSection: 'content/findMarkedSection',
  /** Scroll the marked section into view. */
  ScrollToMarkedSection: 'content/scrollToMarkedSection',
  /** Remove the section marker from the page. */
  ClearSectionMarker: 'content/clearSectionMarker',
  /** Return page and viewport dimensions. */
  GetPageMetrics: 'content/getPageMetrics',
  /** Return info about the detected fixed header. */
  GetHeaderInfo: 'content/getHeaderInfo',
  /**
   * Start the interactive section picker and resolve with the chosen section.
   * Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
   * feature. See docs/architecture/messages.md#dormant-features.
   */
  SelectSectionElement: 'content/selectSectionElement',
  /** Start the interactive element picker and resolve with its rect. */
  SelectElementRect: 'content/selectElementRect',
  /** Start the interactive area picker and resolve with the drawn rect. */
  SelectAreaRect: 'content/selectAreaRect',
  /** Open the region editor for an existing rect and resolve with the edited rect and chosen action. */
  EditRegion: 'content/editRegion',
} as const;

export type BackgroundMessageTypeValue =
  (typeof BackgroundMessageType)[keyof typeof BackgroundMessageType];
export type ContentMessageTypeValue = (typeof ContentMessageType)[keyof typeof ContentMessageType];
