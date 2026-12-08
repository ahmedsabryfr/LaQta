import type { ThemePreference } from '@/types/settings';

export type ResolvedTheme = 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

export const isThemePreference = (value: unknown): value is ThemePreference =>
  typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);

/**
 * Turns the saved theme choice into the theme to paint. `system` follows the OS; a missing or
 * unknown value is treated as `system`, matching the settings default.
 */
export const resolveTheme = (theme: unknown, prefersDark: boolean): ResolvedTheme => {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
};
