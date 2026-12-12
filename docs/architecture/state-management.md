# State Management & Synchronization

LaQta uses a sophisticated state management system that bridges the gap between the modern React-based UI and the asynchronous, multi-context environment of a Chrome extension.

## Settings: one writer, many readers

Settings are owned by the background service worker. UI contexts never write `chrome.storage.local` directly.

### Store architecture

The popup and the annotation editor use [settingsStore.ts](../../apps/extension/src/store/settingsStore.ts), a Zustand store with:

- **`settings`**: Long-term user preferences (theme, quality, breakpoints, delay, ...).
- **`hydration`**: Whether the store has loaded and the last storage `revision` it applied.

Ephemeral UI state (active tab, toast, capturing flag) lives in [uiStore.ts](../../apps/extension/src/store/uiStore.ts) and is not persisted.

### Read and write path

1. **Read**: `initializeSettings()` sends `laqta-settings-read` to the background and applies the returned envelope, then subscribes to `chrome.storage.onChanged` through `subscribeToSettingsEnvelope`.
2. **Write**: `updateSettings(patch)` applies the patch locally (optimistic update), records it as a pending mutation, and sends `laqta-settings-mutate` with a `mutationId` and the store's `sourceId`.
3. **Commit**: [settingsCoordinator.ts](../../apps/extension/src/background/settingsCoordinator.ts) serializes mutations through a write queue, merges the patch (nested objects such as `frameExportSettings` merge one level deep; `screenshotCount` can only be changed by the background), normalizes the result, increments the envelope `revision`, and writes it to `chrome.storage.local`.
4. **Converge**: every UI context receives the new envelope through `storage.onChanged`. Envelopes older than the applied `revision` are ignored, and still-pending local patches are re-applied on top so a quick sequence of edits does not flicker.

The coordinator also handles a `reset` mutation (the About section's "Reset all settings"). It restores every preference to its default and keeps the bookkeeping fields listed in `BOOKKEEPING_SETTING_KEYS` (`screenshotCount`, `engagementPrompt`, `hasSeenResizeInfo`). The what's-new and update-check state live under their own storage keys, so a reset never touches them. `theme` is `light`, `dark` or `system`; a missing value normalizes to `system`, and every page resolves it with `resolveTheme` (`src/shared/theme.ts`).

The background reads the same envelope with `readSettingsEnvelope` when a keyboard shortcut or capture needs runtime options.

### Verifying capturing state

Because the service worker may still be running a long task after the popup closes, the popup asks `state/getCapturing` on startup and the background answers from its `activeOperations` map.

## Data Schema & Migrations

The envelope lives under the versioned key `supershot-settings-v2` ([storageKey.ts](../../apps/extension/src/shared/settings/storageKey.ts)).

- **Migrations and normalizers**: [schema.ts](../../apps/extension/src/shared/settings/schema.ts) (`normalizeSettings`, `normalizeSettingsEnvelope`) fills missing fields, maps legacy values (such as the old `4k` quality preset to `super`), and falls back to safe defaults when stored data is malformed. It also migrates `enableKeyboardShortcut` and the old `reviewPrompt` and `starPrompt` objects into `engagementPrompt`. The envelope `version` field is passed through, not used to branch.
- **Frame export settings** carry their own version, `settingsVersion` (currently 5), and are normalized by `normalizeFrameExportSettings` in [settings.ts](../../apps/extension/src/types/settings.ts). It maps the retired background presets graphite, sunset, meadow and blush to midnight, ember, lagoon and sorbet; resets the window theme to the new default (`light`) for data from before version 5; adds `windowStyle` (default `inset`); repairs `customBackground`; converts the retired `watermarkDisabledUntil` into a plain on/off `watermarkEnabled`; snaps padding to steps of 4 within 0 to 96; and maps old URL modes.

---

[Return to README](README.md)
