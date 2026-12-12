// The frame style controls (background, window style and colour, padding), shared by the frame
// modal and the editor's Export panel. `compact` drops the hints for a narrow panel.
import type { ReactNode } from 'react';
import { Icon } from '@iconify/react/offline';
import {
  BACKGROUND_PRESET_TOKENS,
  FRAME_BACKGROUND_PRESET_ORDER,
  frameBackgroundCss,
} from '@/shared/frameTokens';
import { customBackgroundTokens } from '@/shared/frame/customBackground';
import type { FrameBackgroundChoice, FrameTheme, FrameWindowStyle } from '@/types/settings';
import CustomBackgroundEditor from '../CustomBackgroundEditor';
import RovingRadioGroup, { type RadioOption } from './RovingRadioGroup';
import {
  FRAME_PADDING_MAX,
  FRAME_PADDING_STEP,
  PADDING_CHOICES,
  applyPaddingChoice,
  paddingChoiceOf,
  type FrameDraft,
  type PaddingChoice,
} from './frameDraft';

export const FRAME_FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-indigo-400 dark:focus-visible:ring-offset-slate-900';

/** Swatches per row; the arrow keys move a row up or down by this many. */
const SWATCH_COLUMNS = 5;

const BACKGROUND_OPTIONS: ReadonlyArray<RadioOption<FrameBackgroundChoice>> = [
  ...FRAME_BACKGROUND_PRESET_ORDER.map((id) => ({
    value: id,
    label: BACKGROUND_PRESET_TOKENS[id].label,
  })),
  { value: 'custom', label: 'Custom' },
];

const PADDING_HINTS = Object.fromEntries(
  PADDING_CHOICES.map((choice) => [choice.value, choice.hint])
) as Record<PaddingChoice, string>;

const WINDOW_STYLE_OPTIONS: ReadonlyArray<RadioOption<FrameWindowStyle>> = [
  { value: 'inset', label: 'Inset' },
  { value: 'flat', label: 'Flat' },
];

const WINDOW_STYLE_HINTS: Record<FrameWindowStyle, string> = {
  inset: 'Page framed by the window',
  flat: 'Page fills the window',
};

const WINDOW_THEME_OPTIONS: ReadonlyArray<RadioOption<FrameTheme>> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const WINDOW_THEME_HINTS: Record<FrameTheme, string> = {
  light: 'Pale tinted toolbar',
  dark: 'Deep tinted toolbar',
};

const optionCardClass = (checked: boolean, compact = false) =>
  `flex w-full items-center ${compact ? 'gap-2 rounded-lg p-1.5' : 'gap-2.5 rounded-xl p-2.5'} border text-left transition-colors ${FRAME_FOCUS_RING} ${
    checked
      ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/15'
      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800'
  }`;

/** A small drawing of the window style or theme for the option cards. */
export function WindowGlyph({ style, theme }: { style: FrameWindowStyle; theme: FrameTheme }) {
  const dark = theme === 'dark';
  return (
    <span
      aria-hidden="true"
      className={`flex h-9 w-12 shrink-0 flex-col overflow-hidden rounded-md ring-1 ${
        dark ? 'bg-slate-700 ring-slate-500' : 'bg-slate-200 ring-slate-300'
      }`}
    >
      <span className="flex h-2.5 shrink-0 items-center gap-0.5 px-1">
        <span className={`h-1 w-1 rounded-full ${dark ? 'bg-slate-300' : 'bg-slate-500'}`} />
        <span className={`h-1 w-1 rounded-full ${dark ? 'bg-slate-400' : 'bg-slate-400'}`} />
      </span>
      <span className={`min-h-0 flex-1 ${style === 'inset' ? 'px-[3px] pb-[3px]' : ''}`}>
        <span
          className={`block h-full w-full bg-white ${style === 'inset' ? 'rounded-[3px]' : ''}`}
        />
      </span>
    </span>
  );
}

export function SectionLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
      {children}
    </div>
  );
}

interface DraftControlProps {
  draft: FrameDraft;
  onChange: (changes: Partial<FrameDraft>) => void;
  compact?: boolean;
}

export function BackgroundPicker({
  draft,
  onChange,
  compact = false,
  label = 'Background',
  labelledBy,
  palette,
}: DraftControlProps & {
  label?: string;
  labelledBy?: string;
  /** Saved brand colours offered for the custom background's stops. */
  palette?: readonly string[];
}) {
  const isCustom = draft.backgroundPreset === 'custom';
  const swatchBackground = (value: FrameBackgroundChoice) =>
    frameBackgroundCss(
      value === 'custom'
        ? customBackgroundTokens(draft.customBackground)
        : BACKGROUND_PRESET_TOKENS[value]
    );

  return (
    <>
      <RovingRadioGroup
        label={labelledBy ? undefined : label}
        labelledBy={labelledBy}
        value={draft.backgroundPreset}
        options={BACKGROUND_OPTIONS}
        onChange={(backgroundPreset) => onChange({ backgroundPreset })}
        roving={{ columns: SWATCH_COLUMNS }}
        className={`grid grid-cols-5 ${compact ? 'gap-1.5' : 'gap-x-2 gap-y-2.5'}`}
        optionLabel={compact ? (option) => option.label : undefined}
        optionClassName={(checked) =>
          `group flex min-w-0 flex-col items-stretch gap-1 rounded-lg p-0.5 text-center ${FRAME_FOCUS_RING} ${
            checked ? '' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`
        }
        renderOption={(option, checked) => (
          <>
            <span
              aria-hidden="true"
              title={compact ? option.label : undefined}
              className={`relative flex ${compact ? 'h-7' : 'h-9'} w-full items-center justify-center rounded-md ${
                checked
                  ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-white dark:ring-indigo-400 dark:ring-offset-slate-900'
                  : 'ring-1 ring-slate-900/10 group-hover:ring-slate-900/30 dark:ring-white/15 dark:group-hover:ring-white/40'
              }`}
              style={{ background: swatchBackground(option.value) }}
            >
              {option.value === 'custom' && !checked && (
                <Icon
                  icon="mdi:palette-outline"
                  width="16"
                  height="16"
                  className="text-white drop-shadow"
                />
              )}
              {checked && (
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/60 text-white">
                  <Icon icon="mdi:check" width="14" height="14" />
                </span>
              )}
            </span>
            {!compact && (
              <span
                className={`block truncate text-xs leading-4 ${
                  checked
                    ? 'font-semibold text-indigo-700 dark:text-indigo-300'
                    : 'font-medium text-slate-700 dark:text-slate-200'
                }`}
              >
                {option.label}
              </span>
            )}
          </>
        )}
      />
      {isCustom ? (
        <CustomBackgroundEditor
          value={draft.customBackground}
          onChange={(next) => onChange({ customBackground: next })}
          palette={palette}
        />
      ) : (
        !compact && (
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
            Pick the last swatch to use your own colours.
          </p>
        )
      )}
    </>
  );
}

export function WindowStylePicker({
  draft,
  onChange,
  compact = false,
  labelledBy,
}: DraftControlProps & { labelledBy: string }) {
  return (
    <RovingRadioGroup
      labelledBy={labelledBy}
      value={draft.windowStyle}
      options={WINDOW_STYLE_OPTIONS}
      onChange={(windowStyle) => onChange({ windowStyle })}
      className="grid grid-cols-2 gap-2"
      optionClassName={(checked) => optionCardClass(checked, compact)}
      renderOption={(option) => (
        <>
          <WindowGlyph style={option.value} theme={draft.theme} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">
              {option.label}
            </span>
            {!compact && (
              <span className="block text-xs text-slate-600 dark:text-slate-300">
                {WINDOW_STYLE_HINTS[option.value]}
              </span>
            )}
          </span>
        </>
      )}
    />
  );
}

export function WindowThemePicker({
  draft,
  onChange,
  compact = false,
  labelledBy,
}: DraftControlProps & { labelledBy: string }) {
  return (
    <RovingRadioGroup
      labelledBy={labelledBy}
      value={draft.theme}
      options={WINDOW_THEME_OPTIONS}
      onChange={(theme) => onChange({ theme })}
      className="grid grid-cols-2 gap-2"
      optionClassName={(checked) => optionCardClass(checked, compact)}
      renderOption={(option) => (
        <>
          <WindowGlyph style={draft.windowStyle} theme={option.value} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">
              {option.label}
            </span>
            {!compact && (
              <span className="block text-xs text-slate-600 dark:text-slate-300">
                {WINDOW_THEME_HINTS[option.value]}
              </span>
            )}
          </span>
        </>
      )}
    />
  );
}

export function PaddingPicker({
  draft,
  onChange,
  compact = false,
  labelledBy,
  sliderId,
}: DraftControlProps & { labelledBy: string; sliderId: string }) {
  return (
    <>
      <RovingRadioGroup
        labelledBy={labelledBy}
        value={paddingChoiceOf(draft)}
        options={PADDING_CHOICES}
        onChange={(choice) => {
          const next = applyPaddingChoice(draft, choice);
          onChange({ paddingEnabled: next.paddingEnabled, padding: next.padding });
        }}
        className={`grid grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}
        optionClassName={(checked) =>
          `flex flex-col ${compact ? 'items-center rounded-lg px-1 py-1.5' : 'items-start rounded-xl px-2.5 py-2'} border text-left transition-colors ${FRAME_FOCUS_RING} ${
            checked
              ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/15'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800'
          }`
        }
        renderOption={(option) => (
          <>
            <span
              className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-slate-900 dark:text-slate-50`}
            >
              {option.label}
            </span>
            {!compact && (
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {PADDING_HINTS[option.value]}
              </span>
            )}
          </>
        )}
      />
      <div
        className={`${compact ? 'mt-3' : 'mt-4'} transition-opacity ${draft.paddingEnabled ? '' : 'opacity-50'}`}
      >
        <div className="mb-1 flex items-center justify-between">
          <label
            htmlFor={sliderId}
            className="text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            Fine-tune
          </label>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
            {draft.paddingEnabled ? `${draft.padding}px` : 'Off'}
          </span>
        </div>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={FRAME_PADDING_MAX}
          step={FRAME_PADDING_STEP}
          value={draft.padding}
          aria-valuetext={`${draft.padding} pixels`}
          onChange={(event) => onChange({ padding: Number(event.target.value) })}
          disabled={!draft.paddingEnabled}
          className={`w-full accent-indigo-600 ${FRAME_FOCUS_RING}`}
        />
        {!compact && (
          <div
            aria-hidden="true"
            className="mt-0.5 flex justify-between text-[11px] text-slate-600 dark:text-slate-300"
          >
            <span>0</span>
            <span>48</span>
            <span>96</span>
          </div>
        )}
        {!draft.paddingEnabled && !compact && (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            Pick Snug, Roomy or Wide to turn padding on.
          </p>
        )}
      </div>
    </>
  );
}
