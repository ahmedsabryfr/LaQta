// The export settings in effect: the shared default from Settings → Output, plus the Export
// panel's override for the open image. The override is dropped when another image opens.
import { useCallback, useEffect, useMemo, useState } from 'react';
import useSettingsStore from '@/store/settingsStore';
import { resolveQualityPreset } from '@/shared/quality';
import {
  applyExportPatch,
  differsFromDefaults,
  makeDefaultPatch,
  resolveExportOptions,
  toOutputDefaults,
  withoutDefaultFields,
  type ExportOverride,
  type ExportPatch,
} from '../utils/exportOptions';

const useExportOptions = (imageKey: string | null) => {
  const imageFormat = useSettingsStore((state) => state.settings.imageFormat);
  const frameExportSettings = useSettingsStore((state) => state.settings.frameExportSettings);
  const qualityPreset = useSettingsStore((state) => state.settings.qualityPreset);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  // A failed read still leaves usable defaults, so only a read in flight holds exports back.
  const isReady = useSettingsStore(
    (state) => state.hydration.status === 'ready' || state.hydration.status === 'error'
  );

  const defaults = useMemo(
    () => toOutputDefaults({ imageFormat, frameExportSettings }),
    [frameExportSettings, imageFormat]
  );
  const defaultQuality = resolveQualityPreset(qualityPreset).imageQuality;
  const [override, setOverride] = useState<ExportOverride>({});

  useEffect(() => {
    setOverride({});
  }, [imageKey]);

  const options = useMemo(
    () => resolveExportOptions(defaults, override, defaultQuality),
    [defaultQuality, defaults, override]
  );

  const update = useCallback(
    (patch: ExportPatch) => setOverride((current) => applyExportPatch(defaults, current, patch)),
    [defaults]
  );

  const makeDefault = useCallback(() => {
    updateSettings(makeDefaultPatch(defaults, override));
    setOverride(withoutDefaultFields);
  }, [defaults, override, updateSettings]);

  const resetToDefault = useCallback(() => setOverride(withoutDefaultFields), []);

  return {
    options,
    defaults,
    isReady,
    update,
    differsFromDefault: differsFromDefaults(defaults, override),
    makeDefault,
    resetToDefault,
  };
};

export type UseExportOptionsReturn = ReturnType<typeof useExportOptions>;

export default useExportOptions;
