import { useEffect, useRef, useState } from 'react';
import useSettingsStore from '@/store/settingsStore';
import useUIStore from '@/store/uiStore';
import {
  AFTER_CAPTURE_OPTIONS,
  DELAY_COMMIT_WAIT_MS,
  DELAY_MAX_MS,
  DELAY_MIN_MS,
  DELAY_STEP_MS,
  actionToAfterCapture,
  afterCaptureToAction,
  buildFilenamePreview,
  createDebouncedCommit,
  formatDelay,
  formatDelaySpoken,
  type DebouncedCommit,
} from '../../lib/settingsHelpers';
import {
  FOCUS_RING,
  RowIcon,
  RowText,
  Segmented,
  SettingsGroup,
  StackedHead,
  StackedRow,
  TERTIARY_TEXT,
  ToggleRow,
} from './primitives';

function AfterCaptureRow() {
  const action = useSettingsStore((state) => state.settings.singleCaptureDefaultAction);
  const updateSetting = useSettingsStore((state) => state.updateSetting);

  return (
    <StackedRow>
      <StackedHead>
        <RowIcon icon="mdi:lightning-bolt-outline" />
        <RowText
          title="After a capture"
          description="Viewport and full page. Element and region always ask."
        />
      </StackedHead>
      <Segmented
        full
        label="After a capture"
        value={actionToAfterCapture(action)}
        options={AFTER_CAPTURE_OPTIONS}
        onChange={(choice) =>
          updateSetting('singleCaptureDefaultAction', afterCaptureToAction(choice))
        }
      />
    </StackedRow>
  );
}

function DelayRow() {
  const delayMs = useSettingsStore((state) => state.settings.delayMs);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const [localValue, setLocalValue] = useState(delayMs);
  const commitRef = useRef<DebouncedCommit<number> | null>(null);

  // Keep the latest setter without recreating the debouncer on every render.
  const updateRef = useRef(updateSetting);
  useEffect(() => {
    updateRef.current = updateSetting;
  }, [updateSetting]);

  useEffect(() => {
    const commit = createDebouncedCommit<number>(
      (value) => updateRef.current('delayMs', value),
      DELAY_COMMIT_WAIT_MS
    );
    commitRef.current = commit;
    // Save a change that is still pending when the panel closes.
    return () => commit.flush();
  }, []);

  // Follow changes made elsewhere (another popup, a reset).
  useEffect(() => {
    setLocalValue(delayMs);
  }, [delayMs]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    setLocalValue(value);
    commitRef.current?.schedule(value);
  };

  return (
    <StackedRow>
      <StackedHead>
        <RowIcon icon="mdi:timer-outline" />
        <RowText title="Capture delay" description="Wait for page animations to settle" />
        <span className={`whitespace-nowrap text-xs ${TERTIARY_TEXT}`}>
          {formatDelay(localValue)}
        </span>
      </StackedHead>
      <input
        type="range"
        min={DELAY_MIN_MS}
        max={DELAY_MAX_MS}
        step={DELAY_STEP_MS}
        value={localValue}
        onChange={handleChange}
        onBlur={() => commitRef.current?.flush()}
        aria-label="Capture delay"
        aria-valuetext={formatDelaySpoken(localValue)}
        className={`w-full accent-indigo-600 dark:accent-indigo-400 ${FOCUS_RING}`}
      />
      <div aria-hidden="true" className={`-mt-1 flex justify-between text-xs ${TERTIARY_TEXT}`}>
        <span>0</span>
        <span>1s</span>
        <span>2s</span>
        <span>3s</span>
      </div>
    </StackedRow>
  );
}

function FilenameRow() {
  const prefix = useSettingsStore((state) => state.settings.prefix);
  const imageFormat = useSettingsStore((state) => state.settings.imageFormat);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const preview = buildFilenamePreview(prefix, imageFormat);

  return (
    <StackedRow>
      <StackedHead>
        <RowIcon icon="mdi:file-document-outline" />
        <RowText
          title="Filename prefix"
          description="Optional. Added to the start of every file name."
        />
      </StackedHead>
      <input
        type="text"
        value={prefix}
        maxLength={40}
        onChange={(event) => updateSetting('prefix', event.target.value)}
        placeholder="e.g. client"
        aria-label="Filename prefix"
        className={`w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-[13px] font-medium text-slate-900 placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 ${FOCUS_RING}`}
      />
      <div
        aria-live="polite"
        className={`break-all rounded-md bg-slate-100 px-2 py-1.5 font-mono text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300`}
      >
        <span className="sr-only">File name preview: </span>
        {preview.prefix && (
          <em className="font-semibold not-italic text-indigo-700 dark:text-indigo-300">
            {preview.prefix}
          </em>
        )}
        {preview.rest}
      </div>
    </StackedRow>
  );
}

export default function CaptureSection() {
  const highQualityFullPage = useSettingsStore((state) => state.settings.highQualityFullPage);
  const enableBreakpointMode = useSettingsStore((state) => state.settings.enableBreakpointMode);
  const updateSetting = useSettingsStore((state) => state.updateSetting);
  const setCaptureMode = useUIStore((state) => state.setCaptureMode);

  const handleBreakpointMode = (checked: boolean) => {
    updateSetting('enableBreakpointMode', checked);
    if (!checked) setCaptureMode('single');
  };

  return (
    <SettingsGroup id="capture" title="Capture">
      <AfterCaptureRow />
      <DelayRow />
      <ToggleRow
        icon="mdi:high-definition"
        title="High-quality full page"
        description="Captures long pages in sections. Sharper, a bit slower."
        checked={highQualityFullPage}
        onChange={(checked) => updateSetting('highQualityFullPage', checked)}
      />
      <ToggleRow
        icon="mdi:responsive"
        title="Breakpoint mode"
        description="Adds a switch to capture several screen sizes at once"
        checked={enableBreakpointMode}
        onChange={handleBreakpointMode}
      />
      <FilenameRow />
    </SettingsGroup>
  );
}
