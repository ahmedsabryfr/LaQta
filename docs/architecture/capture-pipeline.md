# Capture Pipeline

LaQta implements a multi-stage capture pipeline that handles everything from simple viewport screenshots to complex, multi-breakpoint full-page stitches.

## The Core: Chrome Debugger API

At the heart of the capture engine is the `chrome.debugger` API. This allows LaQta to bypass standard extension limitations and perform:

- **High-DPI Captures**: Capturing screenshots with a custom `DevicePixelRatio` (e.g., 2x or 3x for Retina-quality).
- **Device Emulation**: Forcing the page into specific dimensions (breakpoints) regardless of the user's current window size.
- **Scrollbar Hiding**: Temporarily hiding scrollbars via `Emulation.setScrollbarsHidden` to ensure a clean capture.

## Capture Workflow

A typical capture follows this lifecycle:

1.  **Request**: The UI sends a message (e.g., `CaptureViewport`, `CaptureBreakpoints`, `CaptureFullPageSequential`; see [messages.md](messages.md)) to [messages.ts](../../src/background/messages.ts).
2.  **Orchestration**: The modules in [flows/](../../src/background/flows) determine the strategy (e.g., `captureAll` in `flows/breakpoints.ts` for breakpoints, `captureWhateverSequence` in `flows/fullPage.ts` for sequential full-page).
3.  **Preparation**:
    - **Debugger Attachment**: [debuggerSession.ts](../../src/background/debuggerSession.ts) (`withDebuggerSession`) attaches via [device.ts](../../src/background/device.ts) and, in one `finally`, resets emulation, restores scroll and detaches.
    - **DOM Mutation**: The content script captures current visible state and handles "sticky/fixed" elements ([sticky.ts](../../src/content/sticky.ts)).
4.  **Execution**:
    - **Viewport Metrics**: Reading current dimensions using [getCurrentViewportMetrics](../../src/background/device.ts).
    - **Snapshot**: Calling `Page.captureScreenshot` via the debugger.
5.  **Stitching (Optional)**: If sequential capture is used ([sequentialCapture.ts](../../src/background/sequentialCapture.ts)), multiple segments are combined in-memory.
6.  **Post-Processing & Download**:
    - **Filename Generation**: [filenameBuilder.ts](../../src/shared/filenameBuilder.ts) creates descriptive names.
    - **Download**: [downloadImage](../../src/background/capture/delivery.ts) uses `chrome.downloads` to save the file (framing and watermarking happen first in [framing.ts](../../src/background/capture/framing.ts)); filenames come from `buildCaptureFilename` in [filename.ts](../../src/background/capture/filename.ts).
7.  **Cleanup**: Detaching the debugger and restoring any DOM mutations (like hidden sticky headers).

## Specialized Capture Strategies

### Full-Page Stitched (`captureWhateverSequence`)

When standard full-page capture fails due to page height or complex rendering, LaQta uses a sequential approach:

- It scrolls the page in segments (usually 600px–1000px).
- Captures each segment independently.
- Stitches them together into a single large bitmap.

### Sticky Element Handling

One of the most complex parts of full-page capture is avoiding duplicate fixed elements (like navigation bars) in the final image.

- **Conversion**: [sticky.ts](../../src/content/sticky.ts) finds elements with `position: fixed` or `position: sticky`.
- **Hiding**: They are temporarily hidden or converted to `absolute` positioning during the middle segments of a stitched capture.
- **Restoration**: They are perfectly restored once the capture is complete.

---

[Return to README](README.md)
