# Message protocol

Every message exchanged inside LaQta is `{ type: <wire value>, ...payload }`. The `type` values are defined once in [`src/shared/messageTypes.ts`](../../apps/extension/src/shared/messageTypes.ts) as `BackgroundMessageType` and `ContentMessageType`; never write string literals at call sites. Payload shapes are in [`src/types/messages.ts`](../../apps/extension/src/types/messages.ts).

Settings synchronisation uses its own constants (`laqta-settings-read`, `laqta-settings-mutate`) in [`src/shared/settings/messages.ts`](../../apps/extension/src/shared/settings/messages.ts) and is handled by `settingsCoordinator.ts`.

Messages that start captures or selection flows are rejected unless the sender is an extension page; see `PRIVILEGED_MESSAGE_TYPES` in [`src/background/messages.ts`](../../apps/extension/src/background/messages.ts).

## Background messages (`BackgroundMessageType`)

Dispatched by `registerMessageHandlers` in `src/background/messages.ts` (sender validation plus lookup); the per-message handlers live in `src/background/message-handlers/` (`capture.ts`, `selection.ts`, `state.ts`).

| Constant                             | Wire value                            | Sender                                                                                              | Purpose                                                                                                                       |
| ------------------------------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `CaptureBreakpoints`                 | `capture/breakpoints`                 | popup (`createBreakpointCaptureActions.ts`)                                                         | Capture every configured breakpoint of the page (captureAll).                                                                 |
| `CaptureFullPageSequential`          | `capture/fullPageSequential`          | popup (`createFullPageCaptureActions.ts`)                                                           | Capture the full page with the debugger-based sequential scroll-and-stitch strategy (High Quality Full Page).                 |
| `CaptureFullPageNative`              | `capture/fullPageNative`              | popup (`createFullPageCaptureActions.ts`)                                                           | Capture the full page by scrolling and stitching `chrome.tabs.captureVisibleTab` tiles (no debugger).                         |
| `CaptureFullPageBreakpoints`         | `capture/fullPageBreakpoints`         | popup (`createFullPageCaptureActions.ts`)                                                           | High-quality full-page capture at every breakpoint width.                                                                     |
| `CaptureFullPageBreakpointsStandard` | `capture/fullPageBreakpointsStandard` | popup (`createFullPageCaptureActions.ts`)                                                           | Standard (non-debugger) full-page capture per breakpoint; always answers with an error asking for high-quality mode.          |
| `CaptureViewport`                    | `capture/viewport`                    | popup (`createBreakpointCaptureActions.ts`)                                                         | Capture only the currently visible viewport.                                                                                  |
| `CaptureElement`                     | `capture/element`                     | popup (`createSelectionCaptureActions.ts`)                                                          | Let the user pick an element on the page, then capture it.                                                                    |
| `CaptureRegion`                      | `capture/region`                      | popup (`createSelectionCaptureActions.ts`)                                                          | Let the user draw or re-edit a region on the page, then capture it.                                                           |
| `CancelCapture`                      | `capture/cancel`                      | popup (`useCaptureActions.ts`), content script (Escape key, `content/messages.ts`)                  | Cancel the active capture operation of a tab (also sent by the content script on Escape).                                     |
| `CaptureProgress`                    | `capture/progress`                    | none in `src/` today                                                                                | Dormant, see [Dormant features](#dormant-features). The background listener ignores it.                                       |
| `SelectAndCaptureSection`            | `section/selectAndCapture`            | none from the UI (popup `handleSectionCapture` in `createSelectionCaptureActions.ts` has no button) | Dormant, see [Dormant features](#dormant-features). Let the user pick a section element, then capture it at every breakpoint. |
| `SelectSection`                      | `section/select`                      | none in `src/` today                                                                                | Dormant, see [Dormant features](#dormant-features). Let the user pick a section element and return its id and selector.       |
| `CaptureSectionBreakpoints`          | `section/captureBreakpoints`          | none in `src/` today (also used as an operation name)                                               | Dormant, see [Dormant features](#dormant-features). Capture an already-marked section at every breakpoint.                    |
| `GetCapturingState`                  | `state/getCapturing`                  | popup (`uiStore.initializeCaptureState`)                                                            | Ask whether any tab currently has an active capture operation.                                                                |

Keyboard shortcuts do not send these messages. `src/background/commands.ts` calls the capture flows directly and only reuses `CaptureViewport`, `CaptureFullPageSequential` and `CaptureFullPageNative` as operation names for cancellation.

## Content messages (`ContentMessageType`)

Sent with `chrome.tabs.sendMessage` (via `sendTabMessageWithTimeout`) and dispatched by the single listener in `registerMessageHandlers` (`src/content/messages.ts`) to the typed handler map in [`src/content/message-handlers/`](../../apps/extension/src/content/message-handlers) (one handler per type; TypeScript fails the build if a type has none). Unknown types get an `INVALID_MESSAGE` error response, and the listener always keeps the response channel open.

| Constant                 | Wire value                       | Sender                                                          | Purpose                                                                                           |
| ------------------------ | -------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `Flash`                  | `content/flash`                  | none in `src/` today                                            | Flash the screen as capture feedback.                                                             |
| `ScrollDown`             | `content/scrollDown`             | none in `src/` today                                            | Scroll down by `amount` px, optionally converting sticky elements first.                          |
| `ScrollUp`               | `content/scrollUp`               | popup (`createScrollActions.ts`)                                | Scroll up by `amount` px, optionally converting sticky elements first.                            |
| `ScrollToTop`            | `content/scrollToTop`            | popup (`createScrollActions.ts`)                                | Scroll to the top of the page, optionally converting sticky elements first.                       |
| `ScrollToBottom`         | `content/scrollToBottom`         | popup (`createScrollActions.ts`)                                | Scroll to the bottom of the page, optionally converting sticky elements first.                    |
| `ConvertStickyElements`  | `content/convertSticky`          | background (`sequentialCapture.ts`, `nativeFullPageCapture.ts`) | Convert fixed/sticky elements to absolute positioning so they do not repeat in stitched captures. |
| `RestoreStickyElements`  | `content/restoreSticky`          | background (`sequentialCapture.ts`, `nativeFullPageCapture.ts`) | Restore every element changed by ConvertStickyElements (plus an explicit list).                   |
| `ClearSelectionOverlays` | `content/clearSelectionOverlays` | background (`selection.ts`)                                     | Remove any selection overlays from the page.                                                      |
| `GetScrollPosition`      | `content/getScrollPosition`      | popup (`createFullPageCaptureActions.ts`)                       | Return the current window scroll position.                                                        |
| `GetVisibleElements`     | `content/getVisibleElements`     | background (`flows/breakpoints.ts`)                             | Return the elements currently visible in the viewport.                                            |
| `ScrollToFirstVisible`   | `content/scrollToFirstVisible`   | background (`flows/breakpoints.ts`)                             | Scroll so the first element of a previously recorded list is visible.                             |
| `ShowToast`              | `content/showToast`              | background (`notifications.ts`)                                 | Show an in-page toast notification.                                                               |
| `FindMarkedSection`      | `content/findMarkedSection`      | background (`flows/section.ts`, dormant)                        | Locate the section marked by section selection.                                                   |
| `ScrollToMarkedSection`  | `content/scrollToMarkedSection`  | background (`flows/section.ts`, dormant)                        | Scroll the marked section into view.                                                              |
| `ClearSectionMarker`     | `content/clearSectionMarker`     | background (`flows/section.ts`, dormant)                        | Remove the section marker from the page.                                                          |
| `GetPageMetrics`         | `content/getPageMetrics`         | none in `src/` today (also exposed on `window.__laqtaContent`)  | Return page and viewport dimensions.                                                              |
| `GetHeaderInfo`          | `content/getHeaderInfo`          | none in `src/` today (also exposed on `window.__laqtaContent`)  | Return info about the detected fixed header.                                                      |
| `SelectSectionElement`   | `content/selectSectionElement`   | background (`selection.ts`, dormant)                            | Start the interactive section picker and resolve with the chosen section.                         |
| `SelectElementRect`      | `content/selectElementRect`      | background (`selection.ts`)                                     | Start the interactive element picker and resolve with its rect.                                   |
| `SelectAreaRect`         | `content/selectAreaRect`         | background (`selection.ts`)                                     | Start the interactive area picker and resolve with the drawn rect.                                |
| `EditRegion`             | `content/editRegion`             | background (`selection.ts`)                                     | Open the region editor for an existing rect and resolve with the edited rect and chosen action.   |

## Content script globals

- `window.__laqtaContentInjected` (boolean): guard that stops the content script from initialising twice on the same page (`src/content/index.ts`).
- `window.__laqtaContent`: helper functions (`getHeaderInfo`, `scrollToTop`, `getPageMetrics`, `getVisibleElements`, `scrollToFirstVisible`, `scrollDown`, `scrollUp`, `scrollToBottom`, `scrollDownWithSticky`, `scrollUpWithSticky`, `convertStickyElements`, `restoreConvertedElements`, `clearMarkedSection`, `findMarkedSection`, `scrollToMarkedSection`, `showToast`, `selectSectionElement`, `selectElementRect`, `selectAreaRect`, `editSelectedRegion`, `lastHeader`) exposed for direct script access (`exposeUtilities` in `src/content/messages.ts`).
- `window.__laqtaStitch`: canvas state used while stitching tiles in the page (`src/background/capture/stitching.ts`).

## Dormant features

These features have working backend code but no UI reaches them. They are kept on purpose for possible future use, and each definition point carries a `Dormant:` comment that links here. Do not list them as user-facing features.

### Section-at-breakpoints capture

The user picks a section of the page (a crosshair picker that marks the element with `data-l-sid`). The background then resizes the viewport to each configured breakpoint with the debugger, scrolls the marked section into view, captures it (plus any fixed header above it) and downloads one image per breakpoint.

Files:

- Message types: `SelectAndCaptureSection`, `SelectSection`, `CaptureSectionBreakpoints` and `ContentMessageType.SelectSectionElement` in `src/shared/messageTypes.ts`; payloads in `src/types/messages.ts`.
- Background handlers: `src/background/message-handlers/selection.ts` (`SelectAndCaptureSection`, `SelectSection`) and `src/background/message-handlers/capture.ts` (`CaptureSectionBreakpoints`).
- Background picker call: `selectSectionElement` in `src/background/selection.ts`.
- Capture flow: `captureSectionBreakpoints` in `src/background/flows/section.ts`.
- Content script: the `SelectSectionElement`, `FindMarkedSection`, `ScrollToMarkedSection` and `ClearSectionMarker` handlers in `src/content/message-handlers/selection.ts`, the picker in `src/content/selection/sectionSelection.ts` and the marker helpers in `src/content/section.ts`.
- Popup: `handleSectionCapture` in `src/pages/popup/hooks/capture/createSelectionCaptureActions.ts`, returned by `useCaptureActions` but not used by any component.
- Tests: `tests/unit/backgroundMessages.test.ts` and `tests/unit/contentMessages.test.ts`.

To ship it:

- Add a popup control that calls `handleSectionCapture` (it needs at least one breakpoint selected).
- Decide whether `SelectSection` plus `CaptureSectionBreakpoints` (pick now, capture later) is still wanted; nothing sends either today.

Caveats:

- The flow always downloads. It ignores the output action (copy, edit) and the capture-action modal.
- It has no large-capture warning like the full-page flows.
- The `sectionId` option is passed along but unused; the flow finds the section through the `data-l-sid` marker.

### Capture progress tracking

`src/background/captureProgress.ts` keeps a `{ captureId, tilesComplete, total }` record in `chrome.storage.session`, meant for a progress bar during long stitched captures. `BackgroundMessageType.CaptureProgress` (`capture/progress`) was meant to broadcast the same progress to extension pages.

Files:

- `src/background/captureProgress.ts`: `updateCaptureProgressSession` and `clearCaptureProgressSession`.
- `src/background/message-handlers/state.ts`: calls `clearCaptureProgressSession` on `CancelCapture`.
- `src/background/messages.ts`: the listener returns early for `CaptureProgress`.
- `src/shared/messageTypes.ts`: the `CaptureProgress` constant.
- Tests: `tests/unit/backgroundSupport.test.ts`.

To ship it:

- Call `updateCaptureProgressSession` (or send `CaptureProgress`) from the stitching loops in `sequentialCapture.ts` and `nativeFullPageCapture.ts`, and clear the record when a capture ends, not only on cancel.
- Add a UI that reads it, for example the popup through `chrome.storage.onChanged`. The popup closes when it loses focus, so it would have to read the current record on open.

Caveats:

- Nothing calls `updateCaptureProgressSession` and nothing reads the record. The only live call, `clearCaptureProgressSession` on cancel, clears a record that is never written.
- The names are stale: the storage key `laqta-offscreen-capture-progress` and the `OffscreenCaptureSessionState` type mention an offscreen document, but LaQta has none. Rename them before using the feature.

## Adding a message

1. Add an entry with a doc comment to the right object in `src/shared/messageTypes.ts`.
2. Add its payload to `BackgroundMessage` or `ContentMessage` in `src/types/messages.ts`.
3. Handle it by adding an entry to a handler map in `src/background/message-handlers/` (or `src/content/message-handlers/` for content messages); add it to `PRIVILEGED_MESSAGE_TYPES` if it starts privileged work.
4. Add a row to this table.
