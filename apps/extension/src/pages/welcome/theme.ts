import { resolveTheme, type ResolvedTheme } from '@/shared/theme';

export type WelcomeTheme = ResolvedTheme;

interface StoredSettingsShape {
  state?: { settings?: { theme?: unknown } };
}

/**
 * Picks the welcome page theme. A fresh install has no stored settings yet, so the page
 * follows the system (`prefers-color-scheme`). Once settings exist in storage, the page
 * matches the popup: the saved `light` or `dark`, or the system when the saved theme is
 * `system` or unset (the settings default).
 */
export const resolveWelcomeTheme = (
  storedSettings: unknown,
  systemPrefersDark: boolean
): WelcomeTheme => {
  if (storedSettings === undefined || storedSettings === null) {
    return resolveTheme('system', systemPrefersDark);
  }
  const theme = (storedSettings as StoredSettingsShape).state?.settings?.theme;
  return resolveTheme(theme, systemPrefersDark);
};
