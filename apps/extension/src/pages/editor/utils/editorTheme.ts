// Paints the editor in the theme picked in LaQta's settings (Light, Dark or System), the same
// way the popup and the settings page do: a `dark` class and `color-scheme` on the root element.
import type { ResolvedTheme } from '@/shared/theme';

interface ThemeRoot {
  classList: { toggle: (token: string, force?: boolean) => unknown };
  style: { colorScheme: string };
}

export const applyDocumentTheme = (root: ThemeRoot, theme: ResolvedTheme) => {
  root.classList.toggle('dark', theme === 'dark');
  // Native controls (scrollbars, colour inputs, form fields) follow the theme too.
  root.style.colorScheme = theme;
};
