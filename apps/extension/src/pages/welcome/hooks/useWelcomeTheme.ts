import { useEffect, useLayoutEffect, useState } from 'react';
import { SETTINGS_STORAGE_KEY } from '@/shared/settings/storageKey';
import { useSystemPrefersDark } from '@/ui/hooks/useResolvedTheme';
import { resolveWelcomeTheme, type WelcomeTheme } from '../theme';

/**
 * Follows `prefers-color-scheme`, unless LaQta settings are already stored, in which case it
 * follows the saved theme (one `storage.local` read plus a change listener). Applies the result
 * to `<html>` as the `dark` class, `data-theme` and `color-scheme`.
 */
export function useWelcomeTheme(): WelcomeTheme {
  const prefersDark = useSystemPrefersDark();
  const [stored, setStored] = useState<unknown>(undefined);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    let active = true;
    chrome.storage.local
      .get(SETTINGS_STORAGE_KEY)
      .then((result) => {
        if (active) setStored(result[SETTINGS_STORAGE_KEY]);
      })
      .catch(() => {
        // Keep following the system theme.
      });

    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && SETTINGS_STORAGE_KEY in changes) {
        setStored(changes[SETTINGS_STORAGE_KEY]?.newValue);
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const theme = resolveWelcomeTheme(stored, prefersDark);

  // Layout effect: set the class before the first paint so the page never flashes the wrong theme.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
  }, [theme]);

  return theme;
}
