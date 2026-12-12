# LaQta privacy policy

Effective: 20 November 2026

LaQta is a local-first screenshot and annotation extension. It handles website content to perform captures requested by the user, but LaQta does not transmit that content to its developer or operate analytics or telemetry in the extension.

LaQta injects a content script on all sites (`<all_urls>`) solely to provide region and element selection and page-scroll capture. The script runs locally in the page and does not send page content anywhere. The `debugger` permission is used only to capture high-resolution or full-page screenshots of the tab the user asked to capture, and the debugger detaches when the capture finishes. No capture data or browsing information leaves your device.

## Information handled locally

LaQta may temporarily process visible website content, page geometry, the active page title and URL used to construct filenames, images opened in the editor, and annotations created by the user. Captures and edits are processed on the user's device.

Preferences, capture count, default actions, update state, and the editor's tool styles and palette are stored in `chrome.storage.local`. A capture handed to the editor passes through `chrome.storage.session` (or `chrome.storage.local` where session storage is unavailable).

The editor autosaves the image you have open, together with its edit history, in the extension's IndexedDB on your device. Nothing is uploaded. LaQta keeps at most 10 of these sessions, for at most 7 days and 200 MB in total, and lists them as **Recent edits** on the editor start screen, where you can remove one or clear them all. Other captures are retained only where the user chooses to download or copy them. Removing the extension clears its Chrome-managed local storage and IndexedDB; exported files remain under the user's control.

## Network requests

Installs from the Chrome Web Store make no network requests. LaQta has no analytics, telemetry, remote configuration or remotely hosted code.

Unpacked (local) builds, such as ones loaded from a source checkout or a downloaded release, also check for new releases by default. They make one anonymous `GET` request to the GitHub API (`api.github.com`, the latest-release endpoint of the LaQta repository) at most once every 24 hours, when the popup opens. The request carries no cookies, identifiers, settings, captures or page data beyond a standard HTTP request, so GitHub sees the IP address and the usual request headers. You can turn this off with **Check for new releases** under Settings > General in the popup (the row is shown only on local builds); when it is off, no request is made. The only data stored from it is the check time, the latest version number and release link, and the version you dismissed, in `chrome.storage.local`.

GitHub builds with one-click updates turned on make one more request, only when you click **Update now**: a `GET` for the release zip of the version GitHub reported (`github.com`, which redirects to GitHub's release download host). Nothing is uploaded. The folder access you grant is used only to replace LaQta's own files in that folder; LaQta does not read, list or send anything else from it. The saved folder handle stays in this browser's IndexedDB. The Chrome Web Store build contains none of this code.

The "Star on GitHub" prompt and links only open the repository page in a new tab when you click them; LaQta makes no request for them.

## Sharing

LaQta does not sell, rent, share, or transfer captured content or browsing data. It does not maintain a server-side database of user screenshots or page content.

## Chrome permissions

- `activeTab`: operate on the tab where the user starts a capture.
- `debugger`: use Chrome capture and device-emulation commands during a requested high-quality capture, then detach.
- `downloads`: save a user-requested capture or export.
- `scripting`: run selection and capture helpers on the active page.
- `storage`: keep local settings and product state.
- `clipboardWrite`: copy an image when requested.
- Content script on all sites (`<all_urls>`): show the selection overlay and handle scrolling and sticky elements on the page. It sends no page data anywhere.
- Host access to `https://github.com/*`, `https://release-assets.githubusercontent.com/*` and `https://objects.githubusercontent.com/*` (GitHub build only): lets the one-click updater download the release zip. The Chrome Web Store build declares no host permissions.

## Changes and contact

Material changes will be disclosed here and, where required, in the product before new data handling begins. Questions can be asked in the project's GitHub issues at <https://github.com/ahmedsabryfr/LaQta/issues>. Security issues should follow [SECURITY.md](SECURITY.md).

LaQta's use of information received from Chrome APIs adheres to the Chrome Web Store User Data Policy, including its Limited Use requirements.
