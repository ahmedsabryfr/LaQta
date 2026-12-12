# Capture Pipeline

LaQta implements a multi-stage capture pipeline that handles everything from simple viewport screenshots to complex, multi-breakpoint full-page stitches.

## The Core: Chrome Debugger API

At the heart of the capture engine is the `chrome.debugger` API. This allows LaQta to bypass standard extension limitations and perform:

- **High-DPI Captures**: Capturing screenshots with a custom `DevicePixelRatio` (e.g., 2x or 3x for Retina-quality).
- **Device Emulation**: Forcing the page into specific dimensions (breakpoints) regardless of the user's current window size.
- **Scrollbar Hiding**: Temporarily hiding scrollbars via `Emulation.setScrollbarsHidden` to ensure a clean capture.

## Capture Workflow

A typical capture follows this lifecycle:

1.  **Request**: The UI sends a message (e.g., `CaptureViewport`, `CaptureBreakpoints`, `CaptureFullPageSequential`; see [messages.md](messages.md)) to [messages.ts](../../apps/extension/src/background/messages.ts).
2.  **Orchestration**: The modules in [flows/](../../apps/extension/src/background/flows) determine the strategy (e.g., `captureAll` in `flows/breakpoints.ts` for breakpoints, `captureWhateverSequence` in `flows/fullPage.ts` for sequential full-page).
3.  **Preparation**:
    - **Debugger Attachment**: [debuggerSession.ts](../../apps/extension/src/background/debuggerSession.ts) (`withDebuggerSession`) attaches via [device.ts](../../apps/extension/src/background/device.ts) and, in one `finally`, resets emulation, restores scroll and detaches.
    - **DOM Mutation**: The content script captures current visible state and handles "sticky/fixed" elements ([sticky.ts](../../apps/extension/src/content/sticky.ts)).
4.  **Execution**:
    - **Viewport Metrics**: Reading current dimensions using [getCurrentViewportMetrics](../../apps/extension/src/background/device.ts).
    - **Snapshot**: Calling `Page.captureScreenshot` via the debugger.
5.  **Stitching (Optional)**: If sequential capture is used ([sequentialCapture.ts](../../apps/extension/src/background/sequentialCapture.ts)), multiple segments are combined in-memory.
6.  **Post-Processing & Download**:
    - **Filename Generation**: [filenameBuilder.ts](../../apps/extension/src/shared/filenameBuilder.ts) creates descriptive names.
    - **Download**: [downloadImage](../../apps/extension/src/background/capture/delivery.ts) uses `chrome.downloads` to save the file (framing and watermarking happen first in [framing.ts](../../apps/extension/src/background/capture/framing.ts)); filenames come from `buildCaptureFilename` in [filename.ts](../../apps/extension/src/background/capture/filename.ts).
7.  **Cleanup**: Detaching the debugger and restoring any DOM mutations (like converted sticky headers).

## Specialized Capture Strategies

### Full-Page Capture Modes

Full-page capture has two modes, chosen by the **High Quality Full Page** setting (on by default, `highQualityFullPage` in [schema.ts](../../apps/extension/src/shared/settings/schema.ts)):

- **Sequential, with the debugger** (`captureWhateverSequence`, the default): each tile is `DEFAULT_CAPTURE_HEIGHT_MULTIPLIER` (2) times the viewport height, capped so it fits one screenshot. The page scrolls by 90% of the tile height per step (`STITCH_SCROLL_STEP_RATIO` in [captureTiming.ts](../../apps/extension/src/shared/captureTiming.ts)). Each tile is captured with `Page.captureScreenshot` and the tiles are stitched into a single large bitmap.
- **Native, no debugger** ([nativeFullPageCapture.ts](../../apps/extension/src/background/nativeFullPageCapture.ts)): when High Quality Full Page is off, LaQta scrolls the page, captures each step with `chrome.tabs.captureVisibleTab`, and stitches those tiles.

### Sticky Element Handling

One of the most complex parts of full-page capture is avoiding duplicate fixed elements (like navigation bars) in the final image.

- **Conversion**: [sticky.ts](../../apps/extension/src/content/sticky.ts) finds elements with `position: fixed` or `position: sticky`. A `fixed` element becomes `absolute` at its current offsets; a `sticky` element becomes `static`. Nothing is hidden.
- **Restoration**: They are perfectly restored once the capture is complete.

---

[Return to README](README.md)
