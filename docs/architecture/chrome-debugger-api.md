# Chrome Debugger API

This document explains the `chrome.debugger` API, why LaQta depends on it, what it can do, and the practical constraints that come with using it in a Chrome extension.

## Short answer

LaQta uses `chrome.debugger` because it is the extension API that lets us send Chrome DevTools Protocol (CDP) commands to the active tab. That gives us capabilities that normal extension APIs do not provide well enough for our capture product:

- capture screenshots through `Page.captureScreenshot`
- resize/emulate the viewport through `Emulation.setDeviceMetricsOverride`
- hide scrollbars through `Emulation.setScrollbarsHidden`
- evaluate page-side code through `Runtime.evaluate`
- capture high-DPI output by controlling device scale and screenshot parameters
- support breakpoint captures, viewport captures, full-page captures, clipped element/region captures, and stitched captures

Other APIs such as `chrome.tabs`, `chrome.runtime`, `chrome.scripting`, `chrome.downloads`, and `chrome.storage` support the product flow. `chrome.debugger` is the core capture engine.

## Official definition

Chrome describes `chrome.debugger` as an alternate transport for Chrome's remote debugging protocol. After attaching to a target, an extension can send CDP commands to instrument network activity, debug JavaScript, mutate DOM and CSS, and inspect or control the page.

In extension terms, `chrome.debugger` is not the DevTools UI. It is a programmatic bridge from the extension background context to the same underlying protocol that DevTools uses.

Official references:

- Chrome extension API: <https://developer.chrome.com/docs/extensions/reference/api/debugger>
- Chrome DevTools Protocol: <https://chromedevtools.github.io/devtools-protocol/>
- CDP `Page` domain: <https://chromedevtools.github.io/devtools-protocol/tot/Page/>
- CDP `Emulation` domain: <https://chromedevtools.github.io/devtools-protocol/tot/Emulation/>
- CDP `Runtime` domain: <https://chromedevtools.github.io/devtools-protocol/tot/Runtime/>

## Permission

The API requires the `debugger` permission in the extension manifest:

```json
{
  "permissions": ["debugger"]
}
```

LaQta declares it in `public/manifest.json`.

This is a powerful permission. Chrome may show users a stronger warning because the extension can interact deeply with the current page while attached.

## Core API surface

`chrome.debugger` itself is intentionally small. Most of the power comes from the CDP commands sent through `sendCommand`.

| API                                                    | Purpose                                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `chrome.debugger.attach(target, requiredVersion)`      | Attach the extension debugger session to a tab or target.                                            |
| `chrome.debugger.detach(target)`                       | End the debugger session.                                                                            |
| `chrome.debugger.sendCommand(target, method, params?)` | Send a CDP command such as `Page.captureScreenshot` or `Runtime.evaluate`.                           |
| `chrome.debugger.getTargets()`                         | List available debug targets.                                                                        |
| `chrome.debugger.onEvent`                              | Receive instrumentation events emitted by attached targets.                                          |
| `chrome.debugger.onDetach`                             | React when Chrome ends the debugging session, for example because the tab closed or DevTools opened. |

LaQta wraps these in `src/background/device.ts`:

- `attachDebugger(tabId)`
- `detachDebugger(target)`
- `sendDebuggerCommand(target, method, params)`
- `setDeviceMetrics(target, metrics)`
- `resetDeviceMetrics(target)`
- `evalInPage(target, expression)`

## Targets and sessions

A debug target can represent a page, iframe, worker, background page, or another debuggable context. In LaQta we mostly use a page target:

```ts
const target = { tabId };
await chrome.debugger.attach(target, '1.3');
```

Chrome 125+ also supports flat sessions for related targets, allowing commands to be routed with a `sessionId` for child targets such as out-of-process iframes. LaQta currently focuses on the active tab target and uses content scripts for DOM-specific frame/page coordination.

## CDP domains available through `chrome.debugger`

For security reasons, extensions do not get every CDP domain through `chrome.debugger`. Chrome lists the available domains as:

- `Accessibility`
- `Audits`
- `CacheStorage`
- `Console`
- `CSS`
- `Database`
- `Debugger`
- `DOM`
- `DOMDebugger`
- `DOMSnapshot`
- `Emulation`
- `Fetch`
- `IO`
- `Input`
- `Inspector`
- `Log`
- `Network`
- `Overlay`
- `Page`
- `Performance`
- `Profiler`
- `Runtime`
- `Storage`
- `Target`
- `Tracing`
- `WebAudio`
- `WebAuthn`

LaQta mainly uses:

- `Page` for screenshots and page enablement
- `Emulation` for viewport/device control and scrollbar hiding
- `Runtime` for evaluating controlled page-side expressions

## Why LaQta uses it

### 1. High-quality screenshot capture

The normal extension screenshot API, `chrome.tabs.captureVisibleTab`, is useful for simple visible-tab screenshots, but it does not give us the same control over device metrics, clipping, high-DPI output, full-page capture, or CDP screenshot options.

With `chrome.debugger`, LaQta can call:

```ts
await sendDebuggerCommand(target, 'Page.captureScreenshot', {
  format: 'png',
  quality: 95,
  fromSurface: true,
  captureBeyondViewport: false,
  optimizeForSpeed: false,
});
```

CDP returns base64 image data, which LaQta then downloads, copies, opens in the editor, or stitches with other captures.

### 2. Breakpoint and device-size captures

LaQta captures the same page at desktop, tablet, and mobile breakpoints without asking the user to manually resize the browser.

That is done through:

```ts
await sendDebuggerCommand(target, 'Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: scale,
  mobile,
  scale: 1,
  screenWidth: width,
  screenHeight: height,
});
```

This lets the extension force the page into a target viewport size, wait for layout to settle, and capture the result.

### 3. Scrollbar-free captures

Screenshots should not include temporary browser scrollbars. LaQta uses:

```ts
await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', {
  hidden: true,
});
```

During cleanup, it clears device metrics and restores scrollbars.

### 4. Full-page and stitched capture

For full-page capture with the debugger, LaQta always stitches tiles:

- scroll the page in segments
- capture each segment
- combine those segments into one final bitmap

The stitched strategy (the default, High Quality Full Page on) uses `Runtime.evaluate` to scroll and measure the page, `Emulation` to set capture dimensions, and `Page.captureScreenshot` to capture each tile.

### 5. Region, element, and section capture

The content script handles selection UX and DOM measurement. The debugger API handles the final pixel capture.

The rough division is:

- content script: identify element/region/section rectangle
- debugger: capture clipped bitmap from the rendered page
- background helpers: post-process, download, copy, or open editor

### 6. Stable capture orchestration from the background worker

Long capture operations run in the background service worker rather than the popup. The popup can close, but the background flow can keep controlling the attached tab until the operation finishes or is cancelled.

## Current LaQta usage map

| Product feature             | Debugger role                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| Current viewport screenshot | Attach, hide scrollbars, capture visible viewport.                                                 |
| Breakpoint capture          | Attach once, iterate selected breakpoints, emulate each size, capture each image.                  |
| Full-page standard capture  | No debugger (High Quality Full Page off): scroll and stitch `chrome.tabs.captureVisibleTab` tiles. |
| Full-page stitched capture  | Scroll with `Runtime.evaluate`, capture repeated viewport-sized tiles, stitch in memory.           |
| Element capture             | Use content-script selection rectangle, then capture a clipped region.                             |
| Region capture              | Use content-script selection rectangle, then capture a clipped region.                             |
| Section capture (dormant)   | Detect section bounds, account for sticky/fixed elements, capture target area.                     |
| High-DPI output             | Set device scale and screenshot quality before capture.                                            |
| Cleanup                     | Clear device emulation, restore scrollbars, detach debugger.                                       |

Section capture has no UI today; see [Dormant features](messages.md#dormant-features).

## Important CDP commands for LaQta

| CDP command                            | Domain      | Why it matters                                                                  |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------- |
| `Page.enable`                          | `Page`      | Enables page domain functionality before page-related commands.                 |
| `Page.captureScreenshot`               | `Page`      | Captures the rendered page and returns base64 image data.                       |
| `Emulation.setDeviceMetricsOverride`   | `Emulation` | Forces viewport dimensions, screen dimensions, DPR, and mobile emulation flags. |
| `Emulation.clearDeviceMetricsOverride` | `Emulation` | Restores the tab after capture.                                                 |
| `Emulation.setScrollbarsHidden`        | `Emulation` | Hides/restores scrollbars for cleaner screenshots.                              |
| `Runtime.enable`                       | `Runtime`   | Enables runtime commands/events.                                                |
| `Runtime.evaluate`                     | `Runtime`   | Runs controlled page expressions for scrolling and measurement.                 |

## `Page.captureScreenshot` details

Useful parameters:

| Parameter               | Meaning                                                              |
| ----------------------- | -------------------------------------------------------------------- |
| `format`                | `png`, `jpeg`, or `webp`. Defaults to `png`.                         |
| `quality`               | JPEG quality from `0` to `100`; applies to JPEG only.                |
| `clip`                  | Captures a specific rectangle rather than the whole visible surface. |
| `fromSurface`           | Captures from the surface rather than the view; defaults to `true`.  |
| `captureBeyondViewport` | Allows capture beyond the viewport in supported cases.               |
| `optimizeForSpeed`      | Prioritizes encoding speed over output size.                         |

Return value:

```ts
{
  data: string; // base64-encoded image data
}
```

LaQta turns this base64 into downloadable files, clipboard payloads, editor payloads, or stitchable canvas segments.

## General use cases for `chrome.debugger`

Beyond LaQta, an extension can use `chrome.debugger` for many DevTools-like workflows:

- screenshot and visual capture tools
- responsive/device preview tools
- network inspection and request analysis
- console log collection
- JavaScript debugging and breakpoint management
- performance profiling
- tracing and diagnostics
- DOM and CSS inspection or mutation
- accessibility inspection
- cache/storage inspection
- request interception through the `Fetch` domain
- automated QA tools for a browser tab
- specialized developer tools embedded in an extension
- page instrumentation for testing or monitoring user-initiated workflows

The API should be treated as a high-trust tool. It is appropriate when the extension genuinely needs CDP-level control and a narrower API cannot meet the product requirement.

## Limitations and caveats

### DevTools conflict

Opening Chrome DevTools for the same tab can detach the extension debugger session. Chrome fires `chrome.debugger.onDetach` when the browser terminates the session.

### Attachment conflicts

Only one debugger client can control a target in the normal case. If another tool is already attached, LaQta can receive errors like "another debugger" or "already attached".

LaQta maps those cases to `DEBUGGER_ALREADY_ATTACHED`.

### Restricted pages

Chrome does not allow extensions to attach to every URL. Browser-internal pages, some extension pages, Chrome Web Store pages, and other protected surfaces may reject attachment or scripting.

### User trust and review sensitivity

The `debugger` permission is powerful and can raise Chrome Web Store review and user-trust questions. LaQta should keep the permission justification explicit:

- attach only for user-initiated captures
- target only the active tab involved in the capture
- detach after capture
- do not exfiltrate screenshot or page data
- keep settings local

### Protocol compatibility

`chrome.debugger.attach` takes a required protocol version. LaQta currently uses `"1.3"`, the stable CDP protocol version. The latest CDP tip-of-tree changes frequently, so commands should be selected conservatively and tested across supported Chrome versions.

### Service worker lifecycle

Manifest V3 background logic runs in a service worker. Long capture flows must be structured carefully so attachment, cancellation, cleanup, and detach happen reliably.

### Page side effects

Device emulation, scrollbar hiding, scrolling, and DOM helper operations can temporarily change the page state. Every capture flow needs cleanup paths that restore metrics, scrollbars, sticky elements, overlays, and any temporary selection UI.

## Safety rules for our implementation

LaQta should continue to follow these rules:

- Attach only after a user action.
- Always detach in a `finally` block.
- Always clear emulation overrides before detaching.
- Route all debugger commands through `sendDebuggerCommand` for consistent errors.
- Avoid broad `Runtime.evaluate` expressions when a content-script helper can do the job more safely.
- Keep debugger usage in the background layer, not scattered through UI components.
- Treat `onDetach` as a real cancellation path.
- Keep user-facing error messages specific for protected pages, tab closure, page crashes, and debugger conflicts.

## Minimal lifecycle example

```ts
const target = await attachDebugger(tabId);

try {
  await sendDebuggerCommand(target, 'Page.enable', {});
  await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', { hidden: true });
  await sendDebuggerCommand(target, 'Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
    scale: 1,
    screenWidth: 1440,
    screenHeight: 900,
  });

  const { data } = await sendDebuggerCommand(target, 'Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });

  return data;
} finally {
  await sendDebuggerCommand(target, 'Emulation.clearDeviceMetricsOverride', {});
  await sendDebuggerCommand(target, 'Emulation.setScrollbarsHidden', { hidden: false });
  await detachDebugger(target);
}
```

## Comparison with related Chrome extension APIs

| API                              | What it is good for                | Why it is not enough by itself                                                          |
| -------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------- |
| `chrome.tabs.captureVisibleTab`  | Simple visible-tab screenshots.    | Limited control over DPR, clipping, full-page capture, emulation, and capture strategy. |
| `chrome.scripting.executeScript` | Injecting or running page helpers. | Can inspect DOM, but cannot capture the rendered surface with CDP screenshot controls.  |
| `chrome.tabs.sendMessage`        | Coordination with content scripts. | Messaging only; no rendering/capture power.                                             |
| `chrome.downloads.download`      | Saving generated images.           | Output only; does not create screenshots.                                               |
| `chrome.storage.local`           | Persisting settings.               | State only; does not affect capture.                                                    |

## Review note

When explaining this permission in store review or user-facing privacy copy, the key point is:

LaQta uses `chrome.debugger` only to perform user-requested screenshot capture of the active tab. The debugger session is temporary, is detached after capture, and is used for viewport emulation, scrollbar hiding, and image capture. Screenshots and settings are processed locally unless the user explicitly exports or copies them.
