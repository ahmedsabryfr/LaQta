import { useEffect, useState } from 'react';
import { DARK_SCHEME_QUERY, resolveTheme, type ResolvedTheme } from '@/shared/theme';

const readPrefersDark = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(DARK_SCHEME_QUERY).matches;

/** Follows `prefers-color-scheme` and updates when the OS theme changes. */
export function useSystemPrefersDark(): boolean {
  const [prefersDark, setPrefersDark] = useState(readPrefersDark);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(DARK_SCHEME_QUERY);
    const onChange = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    setPrefersDark(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return prefersDark;
}

/** The theme to paint for a saved choice (`light`, `dark` or `system`). */
export function useResolvedTheme(theme: unknown): ResolvedTheme {
  return resolveTheme(theme, useSystemPrefersDark());
}
