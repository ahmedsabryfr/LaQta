// The frame modal's working copy of the settings it edits, and what the modal derives from it.

import { resolveFrameBackgroundTokens } from '@/shared/frame/customBackground';
import {
  DEFAULT_FRAME_EXPORT_SETTINGS,
  normalizeFrameExportSettings,
  type FrameBackgroundChoice,
  type FrameCustomBackground,
  type FrameExportSettings,
  type FrameTheme,
  type FrameWindowStyle,
} from '@/types/settings';

export interface FrameDraft {
  backgroundPreset: FrameBackgroundChoice;
  customBackground: FrameCustomBackground;
  paddingEnabled: boolean;
  padding: number;
  windowStyle: FrameWindowStyle;
  theme: FrameTheme;
}

export const FRAME_PADDING_MAX = 96;
export const FRAME_PADDING_STEP = 4;

/** "Dawn · Inset light window · 64px padding", for the preview caption and its label. */
export const describeFrameDraft = (draft: FrameDraft): string => {
  const background = resolveFrameBackgroundTokens(
    draft.backgroundPreset,
    draft.customBackground
  ).label;
  const window = `${draft.windowStyle === 'flat' ? 'Flat' : 'Inset'} ${draft.theme} window`;
  const padding = draft.paddingEnabled ? `${draft.padding}px padding` : 'no padding';
  return `${background} · ${window} · ${padding}`;
};

/** Full frame settings for the preview render: the draft, with no watermark. */
export const framePreviewSettings = (draft: FrameDraft): FrameExportSettings =>
  normalizeFrameExportSettings({
    ...DEFAULT_FRAME_EXPORT_SETTINGS,
    ...draft,
    frameEnabled: true,
    watermarkEnabled: false,
  });

export type PaddingChoice = 'none' | '32' | '64' | '96';

export const PADDING_CHOICES: ReadonlyArray<{ value: PaddingChoice; label: string; hint: string }> =
  [
    { value: 'none', label: 'None', hint: 'Window only' },
    { value: '32', label: 'Snug', hint: '32px' },
    { value: '64', label: 'Roomy', hint: '64px' },
    { value: '96', label: 'Wide', hint: '96px' },
  ];

/** The padding preset that matches the draft, or null for a size set with the slider. */
export const paddingChoiceOf = (draft: FrameDraft): PaddingChoice | null => {
  if (!draft.paddingEnabled) return 'none';
  const match = PADDING_CHOICES.find((choice) => choice.value === String(draft.padding));
  return match ? match.value : null;
};

/** None turns padding off and keeps the size; a size turns it on at that size. */
export const applyPaddingChoice = (draft: FrameDraft, choice: PaddingChoice): FrameDraft =>
  choice === 'none'
    ? { ...draft, paddingEnabled: false }
    : { ...draft, paddingEnabled: true, padding: Number(choice) };
