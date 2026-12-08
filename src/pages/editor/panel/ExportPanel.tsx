// The Export tab: format, size, frame, watermark and file name. Every change applies
// at once to the image that is open; "Make default" writes format, frame and watermark to the
// shared Settings → Output.
import { ClipboardCopy, Download, LoaderCircle } from 'lucide-react';
import type { ImageFormat } from '@/types/common';
import type { FrameExportSettings, FrameUrlMode } from '@/types/settings';
import {
  BackgroundPicker,
  PaddingPicker,
  WindowStylePicker,
  WindowThemePicker,
} from '@/ui/components/frame-modal/FrameStyleControls';
import type { FrameDraft } from '@/ui/components/frame-modal/frameDraft';
import type { UseExportOptionsReturn } from '../hooks/useExportOptions';
import useEditorSettingsStore from '../store/editorSettingsStore';
import { formatEstimatedBytes } from '../utils/exportEstimate';
import { extensionForFormat } from '../utils/exportFileName';
import { QUALITY_MAX, QUALITY_MIN } from '../utils/exportOptions';
import {
  canExportAtOneX,
  clampCustomWidth,
  formatDimensions,
  heightForWidth,
  widthForHeight,
  type ExportDimensions,
  type ExportSizeMode,
} from '../utils/exportSize';
import { PanelNumberField, PanelSection, PanelSegmented, PanelSwitch } from './panelControls';

const FORMAT_OPTIONS: ReadonlyArray<{ value: ImageFormat; label: string }> = [
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
];

const URL_MODE_OPTIONS: ReadonlyArray<{ value: FrameUrlMode; label: string }> = [
  { value: 'title', label: 'Title' },
  { value: 'domain', label: 'Domain' },
  { value: 'url', label: 'URL' },
  { value: 'none', label: 'None' },
];

const formatDensity = (density: number) => `${Math.round(density * 100) / 100}×`;

export interface ExportPanelProps {
  exportOptions: UseExportOptionsReturn;
  imageWidth: number;
  imageHeight: number;
  /** Capture density, when known; enables 1×. */
  density?: number;
  output: ExportDimensions;
  estimatedBytes: number | null;
  /** Download name the field shows when nothing was typed. */
  defaultFileBaseName: string;
  canExport: boolean;
  isExportInProgress: boolean;
  onCopy: () => void;
  onExport: () => void;
}

const ExportPanel = ({
  exportOptions,
  imageWidth,
  imageHeight,
  density,
  output,
  estimatedBytes,
  defaultFileBaseName,
  canExport,
  isExportInProgress,
  onCopy,
  onExport,
}: ExportPanelProps) => {
  const { options, update, differsFromDefault, makeDefault, resetToDefault } = exportOptions;
  const palette = useEditorSettingsStore((state) => state.palette);
  const frame = options.frameExportSettings;
  const isLossy = options.imageFormat !== 'png';
  const oneXAvailable = canExportAtOneX(density);
  const sizeMode: ExportSizeMode = options.size.mode;
  const customWidth = clampCustomWidth(options.size.customWidth ?? imageWidth, imageWidth);
  const extension = extensionForFormat(options.imageFormat);

  const updateFrame = (changes: Partial<FrameExportSettings>) => update({ frame: changes });
  const frameDraft: FrameDraft = {
    backgroundPreset: frame.backgroundPreset,
    customBackground: frame.customBackground,
    paddingEnabled: frame.paddingEnabled,
    padding: frame.padding,
    windowStyle: frame.windowStyle,
    theme: frame.theme,
  };
  const setSize = (mode: ExportSizeMode) =>
    update({
      size:
        mode === 'custom'
          ? { mode, customWidth: output.isOriginal ? imageWidth : output.width }
          : { mode },
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={`flex min-h-9 items-center gap-2 border-b px-4 py-2 text-xs ${
            differsFromDefault
              ? 'border-indigo-100 bg-indigo-50 text-indigo-800 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-200'
              : 'border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400'
          }`}
          data-testid="export-defaults-status"
        >
          {differsFromDefault ? (
            <>
              <span className="min-w-0 flex-1">Changed for this image</span>
              <button
                type="button"
                onClick={makeDefault}
                className="font-semibold underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
              >
                Make default
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={resetToDefault}
                className="font-medium underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
              >
                Reset
              </button>
            </>
          ) : (
            <span>Your defaults from Settings → Output</span>
          )}
        </div>

        <PanelSection title="Format">
          <PanelSegmented
            full
            label="Format"
            value={options.imageFormat}
            options={FORMAT_OPTIONS}
            onChange={(imageFormat) => update({ imageFormat })}
          />
          {isLossy ? (
            <label className="flex items-center gap-3">
              <span className="text-sm text-slate-700 dark:text-slate-200">Quality</span>
              <input
                type="range"
                min={QUALITY_MIN}
                max={QUALITY_MAX}
                step={1}
                value={options.quality}
                onChange={(event) => update({ quality: Number(event.target.value) })}
                className="h-1.5 min-w-0 flex-1 cursor-pointer accent-indigo-600 dark:accent-indigo-400"
                aria-valuetext={`${options.quality} percent`}
              />
              <span className="w-8 text-right text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                {options.quality}
              </span>
            </label>
          ) : (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Quality</span>
              <span className="text-slate-500 dark:text-slate-400">Lossless</span>
            </div>
          )}
        </PanelSection>

        <PanelSection title="Size">
          <PanelSegmented
            full
            label="Size"
            value={sizeMode}
            options={[
              {
                value: 'original',
                label: density && density > 1 ? `Original ${formatDensity(density)}` : 'Original',
              },
              {
                value: '1x',
                label: '1×',
                disabled: !oneXAvailable,
                title: oneXAvailable
                  ? 'One image pixel per CSS pixel'
                  : 'This image has no higher density to reduce',
              },
              { value: 'custom', label: 'Custom' },
            ]}
            onChange={setSize}
          />
          {sizeMode === 'custom' && (
            <div className="flex items-center gap-2">
              <PanelNumberField
                label="Width in pixels"
                value={customWidth}
                min={1}
                max={imageWidth}
                suffix="W"
                onCommit={(width) => update({ size: { mode: 'custom', customWidth: width } })}
              />
              <span aria-hidden="true" className="text-xs text-slate-400">
                ×
              </span>
              <PanelNumberField
                label="Height in pixels"
                value={heightForWidth(customWidth, imageWidth, imageHeight)}
                min={1}
                max={imageHeight}
                suffix="H"
                onCommit={(height) =>
                  update({
                    size: {
                      mode: 'custom',
                      customWidth: clampCustomWidth(
                        widthForHeight(height, imageWidth, imageHeight),
                        imageWidth
                      ),
                    },
                  })
                }
              />
            </div>
          )}
          <div className="flex items-center justify-between text-sm" aria-live="polite">
            <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100">
              {formatDimensions(output)}
            </span>
            <span className="text-slate-500 tabular-nums dark:text-slate-400">
              {estimatedBytes !== null ? formatEstimatedBytes(estimatedBytes) : ''}
            </span>
          </div>
          {!output.isOriginal && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Resampled from the original with high-quality smoothing.
            </p>
          )}
        </PanelSection>

        <PanelSection title="Frame" titleId="export-frame-title">
          <PanelSegmented
            full
            label="Frame"
            value={frame.frameEnabled ? 'on' : 'off'}
            options={[
              { value: 'off', label: 'None' },
              { value: 'on', label: 'Browser frame' },
            ]}
            onChange={(value) => updateFrame({ frameEnabled: value === 'on' })}
          />
          {frame.frameEnabled && (
            <div className="space-y-3.5 pt-1">
              <div>
                <div
                  id="export-frame-background-label"
                  className="mb-1.5 text-sm text-slate-700 dark:text-slate-200"
                >
                  Background
                </div>
                <BackgroundPicker
                  compact
                  draft={frameDraft}
                  onChange={updateFrame}
                  labelledBy="export-frame-background-label"
                  palette={palette}
                />
              </div>
              <div>
                <div className="mb-1.5 text-sm text-slate-700 dark:text-slate-200">Window</div>
                <div className="space-y-1.5">
                  <span id="export-frame-window-style-label" className="sr-only">
                    Window style
                  </span>
                  <WindowStylePicker
                    compact
                    draft={frameDraft}
                    onChange={updateFrame}
                    labelledBy="export-frame-window-style-label"
                  />
                  <span id="export-frame-window-theme-label" className="sr-only">
                    Window colour
                  </span>
                  <WindowThemePicker
                    compact
                    draft={frameDraft}
                    onChange={updateFrame}
                    labelledBy="export-frame-window-theme-label"
                  />
                </div>
              </div>
              <div>
                <div
                  id="export-frame-padding-label"
                  className="mb-1.5 text-sm text-slate-700 dark:text-slate-200"
                >
                  Padding
                </div>
                <PaddingPicker
                  compact
                  draft={frameDraft}
                  onChange={updateFrame}
                  labelledBy="export-frame-padding-label"
                  sliderId="export-frame-padding"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-sm text-slate-700 dark:text-slate-200">Address bar</div>
                <PanelSegmented
                  full
                  label="Address bar"
                  value={frame.urlMode}
                  options={URL_MODE_OPTIONS}
                  onChange={(urlMode) => updateFrame({ urlMode })}
                />
              </div>
            </div>
          )}
        </PanelSection>

        <PanelSection>
          <PanelSwitch
            label="Watermark"
            checked={frame.watermarkEnabled}
            onChange={(watermarkEnabled) => updateFrame({ watermarkEnabled })}
          />
        </PanelSection>

        <PanelSection title="File name">
          <span className="flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900">
            <input
              type="text"
              aria-label="File name"
              spellCheck={false}
              value={options.fileName ?? defaultFileBaseName}
              onChange={(event) => update({ fileName: event.target.value })}
              onBlur={(event) => {
                if (!event.target.value.trim()) update({ fileName: undefined });
              }}
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-900 outline-none focus:ring-0 dark:text-slate-100"
            />
            <span className="shrink-0 text-sm text-slate-400 dark:text-slate-500">
              .{extension}
            </span>
          </span>
        </PanelSection>
      </div>

      <div className="flex shrink-0 gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onCopy}
          disabled={!canExport}
          title="Copy as PNG (the clipboard only takes PNG)"
          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ClipboardCopy className="h-4 w-4" />
          Copy
        </button>
        <button
          type="button"
          onClick={onExport}
          disabled={!canExport}
          className="flex h-9 flex-[1.4] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-900"
        >
          {isExportInProgress ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          {isExportInProgress ? 'Exporting…' : 'Download'}
        </button>
      </div>
    </div>
  );
};

export default ExportPanel;
