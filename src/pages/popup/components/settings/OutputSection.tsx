import { useState } from 'react';
import { Icon } from '@iconify/react/offline';
import useSettingsStore from '@/store/settingsStore';
import { frameBackgroundCss } from '@/shared/frameTokens';
import { resolveFrameBackgroundTokens } from '@/shared/frame/customBackground';
import type { ImageFormat } from '@/types/common';
import FrameBackgroundModal from '@/ui/components/FrameBackgroundModal';
import useFrameExportSettings from '@/ui/hooks/useFrameExportSettings';
import { formatHint } from '../../lib/settingsHelpers';
import {
  FOCUS_RING,
  ROW_SEPARATOR,
  RowIcon,
  RowText,
  Segmented,
  SettingsGroup,
  StackedHead,
  StackedRow,
  TERTIARY_TEXT,
  ToggleRow,
} from './primitives';

const FORMAT_OPTIONS: ReadonlyArray<{ value: ImageFormat; label: string }> = [
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
];

function FrameBackgroundRow({ onOpen }: { onOpen: () => void }) {
  const { frameSettings } = useFrameExportSettings();
  const preset = resolveFrameBackgroundTokens(
    frameSettings.backgroundPreset,
    frameSettings.customBackground
  );
  const background = frameBackgroundCss(preset);
  const windowLabel = `${frameSettings.windowStyle === 'flat' ? 'Flat' : 'Inset'} ${frameSettings.theme} window`;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className={`flex w-full items-center gap-2.5 py-2.5 pl-[54px] pr-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 ${ROW_SEPARATOR} ${FOCUS_RING}`}
    >
      <span
        aria-hidden="true"
        className="h-[22px] w-[30px] shrink-0 rounded-md border border-slate-200 dark:border-slate-800"
        style={{ background }}
      />
      <RowText
        title={preset.label}
        description={`${windowLabel} · ${
          frameSettings.paddingEnabled ? `${frameSettings.padding}px padding` : 'no padding'
        }`}
      />
      <Icon
        icon="mdi:chevron-right"
        width="16"
        height="16"
        aria-hidden="true"
        className={TERTIARY_TEXT}
      />
    </button>
  );
}

export default function OutputSection() {
  const imageFormat = useSettingsStore((state) => state.settings.imageFormat);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const { frameSettings, updateFrameSettings, setWatermarkEnabled } = useFrameExportSettings();
  const [isFrameModalOpen, setIsFrameModalOpen] = useState(false);

  return (
    <>
      <FrameBackgroundModal
        open={isFrameModalOpen}
        backgroundPreset={frameSettings.backgroundPreset}
        customBackground={frameSettings.customBackground}
        paddingEnabled={frameSettings.paddingEnabled}
        padding={frameSettings.padding}
        windowStyle={frameSettings.windowStyle}
        theme={frameSettings.theme}
        onClose={() => setIsFrameModalOpen(false)}
        onSave={(next) => updateFrameSettings(next)}
      />
      <SettingsGroup id="output" title="Output">
        <StackedRow>
          <StackedHead>
            <RowIcon icon="mdi:image-outline" />
            <RowText title="Format" description={formatHint(imageFormat)} />
          </StackedHead>
          <Segmented
            full
            label="Format"
            value={imageFormat}
            options={FORMAT_OPTIONS}
            onChange={(format) => updateSetting('imageFormat', format)}
          />
        </StackedRow>
        <ToggleRow
          icon="mdi:monitor-screenshot"
          title="Framed export"
          description="Browser frame and background around captures"
          checked={frameSettings.frameEnabled}
          onChange={(checked) => updateFrameSettings({ frameEnabled: checked })}
        />
        {frameSettings.frameEnabled && (
          <FrameBackgroundRow onOpen={() => setIsFrameModalOpen(true)} />
        )}
        <ToggleRow
          icon="mdi:watermark"
          title="Watermark"
          description={'“Captured with LaQta” on downloads and copies.'}
          checked={frameSettings.watermarkEnabled}
          onChange={setWatermarkEnabled}
        />
      </SettingsGroup>
    </>
  );
}
