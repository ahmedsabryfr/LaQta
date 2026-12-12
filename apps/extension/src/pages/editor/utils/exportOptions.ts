// One output-settings model. The shared default is the popup's Settings → Output (format, frame,
// watermark), the same settings captures use. The Export panel keeps an override for the image
// that is open; "Make default" writes the override's format and frame back to the shared settings.
import type { ImageFormat } from '@/types/common';
import {
  DEFAULT_FRAME_EXPORT_SETTINGS,
  normalizeFrameExportSettings,
  type FrameExportSettings,
  type Settings,
} from '@/types/settings';
import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { ORIGINAL_SIZE, type ExportSizeChoice } from './exportSize';

/** The shared default, from the popup's Settings → Output. */
export type OutputDefaults = Pick<Settings, 'imageFormat' | 'frameExportSettings'>;

export interface ExportOverride {
  imageFormat?: ImageFormat;
  /** Only the frame fields that differ from the default. */
  frame?: Partial<FrameExportSettings>;
  /** JPEG/WebP quality, 1-100. */
  quality?: number;
  size?: ExportSizeChoice;
  /** Typed download name without extension; unset uses the image's default name. */
  fileName?: string;
}

/** Everything one export or copy needs. */
export interface ExportOptions {
  imageFormat: ImageFormat;
  frameExportSettings: FrameExportSettings;
  quality: number;
  size: ExportSizeChoice;
  fileName?: string;
}

export type ExportPatch = Omit<ExportOverride, 'frame'> & { frame?: Partial<FrameExportSettings> };

const IMAGE_FORMATS: readonly ImageFormat[] = ['png', 'jpeg', 'webp'];

export const QUALITY_MIN = 1;
export const QUALITY_MAX = 100;

export const clampQuality = (value: number): number =>
  Number.isFinite(value)
    ? Math.min(QUALITY_MAX, Math.max(QUALITY_MIN, Math.round(value)))
    : DEFAULT_IMAGE_QUALITY;

/** The shared default as the editor reads it, repaired like the popup repairs it. */
export const toOutputDefaults = (
  settings: Partial<Settings> | null | undefined
): OutputDefaults => ({
  imageFormat: IMAGE_FORMATS.includes(settings?.imageFormat as ImageFormat)
    ? (settings!.imageFormat as ImageFormat)
    : 'png',
  frameExportSettings: normalizeFrameExportSettings(
    settings?.frameExportSettings ?? DEFAULT_FRAME_EXPORT_SETTINGS
  ),
});

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const frameKeys = (frame: Partial<FrameExportSettings>) =>
  (Object.keys(frame) as Array<keyof FrameExportSettings>).filter(
    (key) => key !== 'settingsVersion'
  );

export const resolveExportOptions = (
  defaults: OutputDefaults,
  override: ExportOverride,
  defaultQuality: number = DEFAULT_IMAGE_QUALITY
): ExportOptions => ({
  imageFormat: override.imageFormat ?? defaults.imageFormat,
  frameExportSettings: normalizeFrameExportSettings({
    ...defaults.frameExportSettings,
    ...(override.frame ?? {}),
    settingsVersion: DEFAULT_FRAME_EXPORT_SETTINGS.settingsVersion,
  }),
  quality: clampQuality(override.quality ?? defaultQuality),
  size: override.size ?? ORIGINAL_SIZE,
  fileName: override.fileName,
});

/**
 * Applies a change from the panel. A format or frame field set back to the default stops being
 * an override, so "Make default" only appears while something really differs.
 */
export const applyExportPatch = (
  defaults: OutputDefaults,
  override: ExportOverride,
  patch: ExportPatch
): ExportOverride => {
  const next: ExportOverride = { ...override };
  if (patch.imageFormat !== undefined) {
    if (patch.imageFormat === defaults.imageFormat) delete next.imageFormat;
    else next.imageFormat = patch.imageFormat;
  }
  if (patch.frame) {
    const merged: Partial<FrameExportSettings> = { ...(override.frame ?? {}), ...patch.frame };
    const frame: Partial<FrameExportSettings> = {};
    for (const key of frameKeys(merged)) {
      if (!sameValue(merged[key], defaults.frameExportSettings[key])) {
        (frame as Record<string, unknown>)[key] = merged[key];
      }
    }
    if (frameKeys(frame).length > 0) next.frame = frame;
    else delete next.frame;
  }
  if (patch.quality !== undefined) next.quality = clampQuality(patch.quality);
  if (patch.size !== undefined) next.size = patch.size;
  if ('fileName' in patch) {
    if (patch.fileName === undefined) delete next.fileName;
    else next.fileName = patch.fileName;
  }
  return next;
};

/** True when the export's format, frame or watermark differ from the shared default. */
export const differsFromDefaults = (
  defaults: OutputDefaults,
  override: ExportOverride
): boolean => {
  const options = resolveExportOptions(defaults, override);
  return (
    options.imageFormat !== defaults.imageFormat ||
    !sameValue(
      options.frameExportSettings,
      normalizeFrameExportSettings(defaults.frameExportSettings)
    )
  );
};

/** The settings patch "Make default" writes: this export's format and frame, watermark included. */
export const makeDefaultPatch = (
  defaults: OutputDefaults,
  override: ExportOverride
): OutputDefaults => {
  const options = resolveExportOptions(defaults, override);
  return { imageFormat: options.imageFormat, frameExportSettings: options.frameExportSettings };
};

/** The override once its format and frame have become the default (or were reset). */
export const withoutDefaultFields = (override: ExportOverride): ExportOverride => {
  const next = { ...override };
  delete next.imageFormat;
  delete next.frame;
  return next;
};
