# Security policy

## Supported versions

Security updates are provided for the latest version published in the Chrome Web Store (currently 2.2.x). Chrome updates extensions automatically, so older versions are not patched separately. Older versions and unofficial forks are not supported by the LaQta maintainers.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the **Security** tab of the repository and choose **Report a vulnerability**. Do not open a public issue for a security problem.

Include:

- the affected version and browser version;
- clear reproduction steps;
- the impact you believe is possible;
- any proof of concept that can be shared safely.

Do not include real user screenshots, credentials, or sensitive browsing data.

## Response targets

- We aim to acknowledge a report within 7 days.
- We aim to send a status update, including whether we can reproduce the issue and the expected fix timeline, within 30 days.
- These are targets for a volunteer-maintained project, not guarantees. Fixes ship through the Chrome Web Store, whose review time we do not control.

## Coordinated disclosure

Please keep the details of a vulnerability private until a fix is available to users, or until we have agreed on a disclosure date together. We will credit reporters in the release notes unless you prefer to stay anonymous. If you do not hear back within the targets above, you may follow up on the report. Please do not disclose publicly without giving us a reasonable chance to respond.

## Scope priorities

Reports involving extension permission misuse, capture-data exposure, arbitrary code execution, unsafe page injection, Chrome debugger lifecycle failures, or malicious release artifacts receive the highest priority.

## One-click updater (GitHub build)

The GitHub build can replace its own files in the folder the user chose. The Chrome Web Store build does not contain this code. The updater is built to fail closed:

- **Digest check.** The release zip must match the SHA-256 digest that the GitHub API reports for the asset. With no digest the one-click path is refused and the manual download is offered.
- **Same-key check.** The new `manifest.json` must carry the same `key` as the running one, so the update keeps the same extension ID, and must have a newer version.
- **New permissions need a yes.** Added permissions or host permissions are listed and need an explicit confirm.
- **Zip-slip protection.** The zip reader rejects absolute paths, `..` segments and backslashes, duplicate paths, and anything over a size cap. It checks each file's CRC.
- **Folder check.** Before every update LaQta proves the chosen folder is the one Chrome loads LaQta from.
- **Limited deletes.** Only files listed in the old `laqta-files.json` and absent from the new one are deleted. Other files in the folder are never touched.
- **Rollback.** Old bytes are kept in memory. If any write fails, every file is restored and new files are removed. `manifest.json` is written last.

The digest comes from the same GitHub account that serves the zip, so it protects against a corrupted or swapped download, not against a compromised release. Release provenance attestations cover that case.

## The `debugger` permission

LaQta requests Chrome's `debugger` permission. It is the most sensitive permission in the manifest, so this section describes exactly how it is used. Every statement below can be checked in `apps/extension/src/background` (start with `debuggerSession.ts` and `device.ts`).

**What it is used for.** LaQta sends a small set of Chrome DevTools Protocol commands to the tab you are capturing, to take high-resolution screenshots and to emulate a viewport size for responsive and full-page captures:

- `Page.enable` and `Page.captureScreenshot` to take the screenshot;
- `Emulation.setDeviceMetricsOverride`, `Emulation.clearDeviceMetricsOverride`, and `Emulation.setScrollbarsHidden` to resize the viewport and hide scrollbars during capture;
- `Runtime.enable` and `Runtime.evaluate` to run fixed expressions that read the scroll position and page dimensions and scroll the page (`window.scrollTo`, `window.scrollY`, and document size measurements).

**When it attaches and detaches.** The debugger attaches only when you start a capture that needs it (from the popup, a keyboard shortcut, or the element and region selection flow). Every such capture runs inside a single helper, `withDebuggerSession`, which attaches, runs the capture, and then always cleans up in a `finally` block: it resets emulation, restores the original scroll position, and detaches. There is no long-lived or background session. Chrome shows its "started debugging this browser" banner while a session is attached. The native full-page mode (used when High Quality Full Page is off) stitches tab screenshots with `chrome.tabs.captureVisibleTab` and does not attach the debugger.

**If the session is interrupted.** If Chrome, DevTools, or you end the debugging session during a capture, LaQta listens for `chrome.debugger.onDetach`, marks the operation cancelled, and stops. Deliberate detaches by LaQta itself are recognised and not treated as cancellations.

**What it never does.** LaQta does not use the `Network`, `DOM`, `Input`, `Fetch`, `Storage`, or cookie-related protocol domains, does not subscribe to debugger events (`chrome.debugger.onEvent`), and does not enumerate other targets (`chrome.debugger.getTargets`). It does not read page content, cookies, or credentials through the debugger, and it does not click or type on your behalf. The debugger commands themselves do no network I/O. The Chrome Web Store build makes no network requests; local builds make the daily GitHub release check, and the GitHub build downloads the release zip when you click **Update now** (see [PRIVACY.md](PRIVACY.md)). No capture or page data is ever sent, so captured images are never transmitted. Only extension pages can request captures; the background worker rejects capture messages from content scripts.
