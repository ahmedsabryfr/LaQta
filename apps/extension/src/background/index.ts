import { registerCommandHandlers } from './commands';
import { registerMessageHandlers } from './messages';
import { registerInstallWelcomeHandler, registerUpdateReleaseNotesHandler } from './onboarding';
import { registerDebuggerDetachHandler } from './operations';
import { registerSettingsCoordinator } from './settingsCoordinator';

import { UPDATE_INFO_STORAGE_KEY, type UpdateInfo } from '@/types/updateInfo';

registerSettingsCoordinator();
registerMessageHandlers();
registerCommandHandlers();
registerDebuggerDetachHandler();
registerInstallWelcomeHandler();
registerUpdateReleaseNotesHandler();

// Track extension updates for "What's New" card
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'update') {
    const updateInfo: UpdateInfo = {
      previousVersion: details.previousVersion,
      currentVersion: chrome.runtime.getManifest().version,
      updatedAt: Date.now(),
    };

    chrome.storage.local.set({
      [UPDATE_INFO_STORAGE_KEY]: updateInfo,
    });
  }
});
