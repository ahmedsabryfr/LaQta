// Content script - lightweight helpers for screenshot capture
// This content script assists with scrolling, measuring, selection overlays, and notifications.

import { registerMessageHandlers, setupCleanupListeners, exposeUtilities } from './messages';

(function () {
  // Guard against multiple injections
  if (window.__laqtaContentInjected) return;
  window.__laqtaContentInjected = true;

  // Expose utilities on window.__laqtaContent
  exposeUtilities();

  // Setup cleanup listeners for page unload and extension disconnect
  setupCleanupListeners();

  // Register all message handlers
  registerMessageHandlers();
})();
