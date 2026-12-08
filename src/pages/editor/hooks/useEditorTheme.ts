// The editor follows the theme saved in LaQta's settings and the OS when that is System.
import { useLayoutEffect } from 'react';
import useSettingsStore from '@/store/settingsStore';
import { useResolvedTheme } from '@/ui/hooks/useResolvedTheme';
import { applyDocumentTheme } from '../utils/editorTheme';

const useEditorTheme = () => {
  const preference = useSettingsStore((state) => state.settings.theme);
  const theme = useResolvedTheme(preference);

  useLayoutEffect(() => {
    applyDocumentTheme(document.documentElement, theme);
  }, [theme]);

  return { preference, theme };
};

export default useEditorTheme;
