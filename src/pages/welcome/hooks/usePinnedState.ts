import { useEffect, useState } from 'react';

type UserSettingsEvent = chrome.events.Event<(settings: chrome.action.UserSettings) => void>;

/**
 * Whether LaQta's toolbar icon is pinned, from `chrome.action.getUserSettings()`.
 * Updates through `action.onUserSettingsChanged` (Chrome 130+) and, on older versions,
 * whenever the tab regains focus. `null` while unknown or outside the extension runtime.
 */
export function usePinnedState(): boolean | null {
  const [pinned, setPinned] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof chrome === 'undefined' || typeof chrome.action?.getUserSettings !== 'function') {
      return;
    }
    let active = true;
    const check = () => {
      chrome.action
        .getUserSettings()
        .then((settings) => {
          if (active) setPinned(settings.isOnToolbar);
        })
        .catch(() => {
          // Unknown; the step text still explains how to pin.
        });
    };
    const onSettingsChanged = (settings: chrome.action.UserSettings) => {
      if (typeof settings.isOnToolbar === 'boolean') setPinned(settings.isOnToolbar);
    };
    const changeEvent = (chrome.action as { onUserSettingsChanged?: UserSettingsEvent })
      .onUserSettingsChanged;

    check();
    changeEvent?.addListener(onSettingsChanged);
    window.addEventListener('focus', check);
    return () => {
      active = false;
      changeEvent?.removeListener(onSettingsChanged);
      window.removeEventListener('focus', check);
    };
  }, []);

  return pinned;
}
