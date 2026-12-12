import { useState } from 'react';
import { Icon } from '@iconify/react/offline';
import useSettingsStore from '@/store/settingsStore';
import type { ThemePreference } from '@/types/settings';
import { useCaptureShortcuts } from '@/ui/hooks/useCaptureShortcuts';
import { useInstallType } from '@/ui/hooks/useInstallType';
import { hasUnsetShortcuts, summarizeShortcuts } from '@/ui/lib/shortcuts';
import ShortcutSettingsModal from '../ShortcutSettingsModal';
import ShortcutsNotSetNotice from '../ShortcutsNotSetNotice';
import {
  FOCUS_RING,
  ROW_BASE,
  RowIcon,
  RowText,
  Segmented,
  SettingsGroup,
  TERTIARY_TEXT,
  ToggleRow,
} from './primitives';

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

function ThemeRow() {
  const theme = useSettingsStore((state) => state.settings.theme);
  const updateSetting = useSettingsStore((state) => state.updateSetting);

  return (
    <div className={ROW_BASE}>
      <RowIcon icon="mdi:theme-light-dark" />
      <RowText title="Theme" description="System follows your OS" />
      <Segmented
        label="Theme"
        value={theme}
        options={THEME_OPTIONS}
        onChange={(next) => updateSetting('theme', next)}
      />
    </div>
  );
}

function ShortcutsRow() {
  const enabled = useSettingsStore((state) => state.settings.enableKeyboardShortcuts);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const shortcuts = useCaptureShortcuts();
  const [isOpen, setIsOpen] = useState(false);
  const summary = enabled
    ? summarizeShortcuts(shortcuts)
    : `Off · ${summarizeShortcuts(shortcuts)}`;

  return (
    <>
      <ShortcutSettingsModal
        open={isOpen}
        enabled={enabled}
        shortcuts={shortcuts}
        onClose={() => setIsOpen(false)}
        onToggleEnabled={(checked) => updateSetting('enableKeyboardShortcuts', checked)}
      />
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        className={`${ROW_BASE} w-full text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 ${FOCUS_RING}`}
      >
        <RowIcon icon="mdi:keyboard-outline" />
        <RowText title="Keyboard shortcuts" description={summary} />
        <span className={`flex items-center gap-1 whitespace-nowrap text-xs ${TERTIARY_TEXT}`}>
          Edit
          <Icon icon="mdi:chevron-right" width="16" height="16" aria-hidden="true" />
        </span>
      </button>
      {hasUnsetShortcuts(shortcuts) && <ShortcutsNotSetNotice className="mx-3.5 mb-3" />}
    </>
  );
}

export default function GeneralSection() {
  const installType = useInstallType();
  const checkForUpdates = useSettingsStore((state) => state.settings.checkForUpdates);
  const updateSetting = useSettingsStore((state) => state.updateSetting);

  return (
    <SettingsGroup id="general" title="General">
      <ThemeRow />
      <ShortcutsRow />
      {installType === 'development' && (
        <ToggleRow
          icon="mdi:update"
          title={
            <>
              Check for new releases
              <span className="ml-1.5 rounded-full bg-indigo-50 px-2 py-px align-[1px] text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                Local build
              </span>
            </>
          }
          description="One anonymous GitHub request a day. Store installs never check."
          checked={checkForUpdates}
          onChange={(checked) => updateSetting('checkForUpdates', checked)}
        />
      )}
    </SettingsGroup>
  );
}
