import { useCallback, useMemo } from 'react';
import useSettingsStore from '@/store/settingsStore';
import {
  DEFAULT_FRAME_EXPORT_SETTINGS,
  normalizeFrameExportSettings,
  type FrameExportSettings,
} from '@/types/settings';

const useFrameExportSettings = () => {
  const frameSettingsValue = useSettingsStore((state) => state.settings.frameExportSettings);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const isHydrated = useSettingsStore((state) => state.hydration.status === 'ready');

  const frameSettings = useMemo(
    () => normalizeFrameExportSettings(frameSettingsValue),
    [frameSettingsValue]
  );

  const updateFrameSettings = useCallback(
    (updates: Partial<FrameExportSettings>) => {
      const next = normalizeFrameExportSettings({
        ...frameSettings,
        ...updates,
        settingsVersion: DEFAULT_FRAME_EXPORT_SETTINGS.settingsVersion,
      });

      updateSetting('frameExportSettings', next);
    },
    [frameSettings, updateSetting]
  );

  const setWatermarkEnabled = useCallback(
    (enabled: boolean) => updateFrameSettings({ watermarkEnabled: enabled }),
    [updateFrameSettings]
  );

  return {
    frameSettings,
    updateFrameSettings,
    isHydrated,
    setWatermarkEnabled,
  };
};

export default useFrameExportSettings;
