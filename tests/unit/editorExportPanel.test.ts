import { describe, expect, it } from 'vitest';
import {
  canExportAtOneX,
  clampCustomWidth,
  formatDimensions,
  heightForWidth,
  planResampleSteps,
  resolveExportDimensions,
  widthForHeight,
} from '@/pages/editor/utils/exportSize';
import {
  FILE_OVERHEAD_BYTES,
  estimateExportBytes,
  formatEstimatedBytes,
  pickSampleTiles,
} from '@/pages/editor/utils/exportEstimate';
import {
  MAX_FILE_BASE_NAME_LENGTH,
  buildDownloadName,
  defaultFileBaseName,
  extensionForFormat,
  extensionForMime,
  sanitizeFileBaseName,
} from '@/pages/editor/utils/exportFileName';
import {
  applyExportPatch,
  clampQuality,
  differsFromDefaults,
  makeDefaultPatch,
  resolveExportOptions,
  toOutputDefaults,
  withoutDefaultFields,
  type ExportOverride,
} from '@/pages/editor/utils/exportOptions';
import { COPY_MIME, imageFormatToMime } from '@/pages/editor/utils/clipboardFormat';
import {
  getFrameInsets,
  getPreviewScale,
  MAX_PREVIEW_PIXELS,
} from '@/pages/editor/utils/framePreview';
import { getContentSize, getStageOffset, getStageOffsets } from '@/pages/editor/utils/zoomMath';
import { defaultSettings } from '@/shared/settings/schema';
import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { DEFAULT_FRAME_EXPORT_SETTINGS } from '@/types/settings';

describe('resolveExportDimensions', () => {
  it('keeps the original size, marked for the 1:1 path', () => {
    expect(resolveExportDimensions(2880, 1800, { mode: 'original' }, 2)).toEqual({
      width: 2880,
      height: 1800,
      isOriginal: true,
    });
  });

  it('divides by the capture density for 1×', () => {
    expect(resolveExportDimensions(2880, 1800, { mode: '1x' }, 2)).toEqual({
      width: 1440,
      height: 900,
      isOriginal: false,
    });
    // A 2.5x capture of a 1440 px wide page.
    expect(resolveExportDimensions(3600, 2250, { mode: '1x' }, 2.5)).toEqual({
      width: 1440,
      height: 900,
      isOriginal: false,
    });
  });

  it('treats 1× without a usable density as the original', () => {
    for (const density of [undefined, 1, 0.5, Number.NaN]) {
      expect(resolveExportDimensions(1440, 900, { mode: '1x' }, density).isOriginal).toBe(true);
    }
    expect(canExportAtOneX(undefined)).toBe(false);
    expect(canExportAtOneX(1)).toBe(false);
    expect(canExportAtOneX(2)).toBe(true);
  });

  it('keeps the aspect ratio for a custom width and never upscales', () => {
    expect(resolveExportDimensions(2880, 1800, { mode: 'custom', customWidth: 1000 })).toEqual({
      width: 1000,
      height: 625,
      isOriginal: false,
    });
    expect(
      resolveExportDimensions(2880, 1800, { mode: 'custom', customWidth: 9999 }).isOriginal
    ).toBe(true);
    expect(
      resolveExportDimensions(2880, 1800, { mode: 'custom', customWidth: 2880 }).isOriginal
    ).toBe(true);
    expect(resolveExportDimensions(2880, 1800, { mode: 'custom', customWidth: 0 }).width).toBe(1);
  });

  it('keeps tall full-page captures in proportion', () => {
    expect(resolveExportDimensions(2880, 20001, { mode: '1x' }, 2)).toEqual({
      width: 1440,
      height: 10001,
      isOriginal: false,
    });
  });

  it('converts between width and height in proportion', () => {
    expect(heightForWidth(1440, 2880, 1800)).toBe(900);
    expect(widthForHeight(900, 2880, 1800)).toBe(1440);
    expect(heightForWidth(1, 2880, 10)).toBe(1);
    expect(clampCustomWidth(12.6, 100)).toBe(13);
    expect(clampCustomWidth(Number.NaN, 100)).toBe(100);
    expect(formatDimensions({ width: 2880, height: 1800 })).toBe('2880 × 1800 px');
  });
});

describe('planResampleSteps', () => {
  it('needs no step when nothing shrinks', () => {
    expect(planResampleSteps(1440, 900, 1440, 900)).toEqual([]);
  });

  it('goes 2× to 1× in one step', () => {
    expect(planResampleSteps(2880, 1800, 1440, 900)).toEqual([{ width: 1440, height: 900 }]);
  });

  it('never more than halves in a step and ends on the target', () => {
    const steps = planResampleSteps(7000, 4000, 1000, 571);
    let previous = { width: 7000, height: 4000 };
    for (const step of steps) {
      expect(step.width).toBeGreaterThanOrEqual(Math.ceil(previous.width / 2));
      expect(step.height).toBeGreaterThanOrEqual(Math.ceil(previous.height / 2));
      previous = step;
    }
    expect(steps.at(-1)).toEqual({ width: 1000, height: 571 });
  });
});

describe('file size estimate', () => {
  it('samples the whole image when it is small', () => {
    expect(pickSampleTiles(500, 400)).toEqual([{ x: 0, y: 0, width: 500, height: 400 }]);
  });

  it('spreads tiles over a large image, inside its bounds', () => {
    const tiles = pickSampleTiles(2880, 1800);
    expect(tiles).toHaveLength(4);
    for (const tile of tiles) {
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.y).toBeGreaterThanOrEqual(0);
      expect(tile.x + tile.width).toBeLessThanOrEqual(2880);
      expect(tile.y + tile.height).toBeLessThanOrEqual(1800);
    }
    expect(new Set(tiles.map((tile) => `${tile.x},${tile.y}`)).size).toBe(4);
  });

  it('samples down a column on a tall page', () => {
    const tiles = pickSampleTiles(1440, 20000);
    expect(new Set(tiles.map((tile) => tile.x)).size).toBe(1);
    expect(new Set(tiles.map((tile) => tile.y)).size).toBe(4);
  });

  it('scales the measured bytes per pixel to the output and adds the frame', () => {
    expect(estimateExportBytes({ imagePixels: 2880 * 1800, imageBytesPerPixel: 0.5 })).toBe(
      2_592_000 + FILE_OVERHEAD_BYTES
    );
    // Quartering the pixels (2× to 1×) quarters the image part.
    expect(estimateExportBytes({ imagePixels: 1440 * 900, imageBytesPerPixel: 0.5 })).toBe(
      648_000 + FILE_OVERHEAD_BYTES
    );
    expect(
      estimateExportBytes({
        imagePixels: 100,
        imageBytesPerPixel: 1,
        framePixels: 50,
        frameBytesPerPixel: 2,
      })
    ).toBe(200 + FILE_OVERHEAD_BYTES);
  });

  it('formats sizes the way file managers do', () => {
    expect(formatEstimatedBytes(1_600_000)).toBe('≈ 1.6 MB');
    expect(formatEstimatedBytes(12_400_000)).toBe('≈ 12 MB');
    expect(formatEstimatedBytes(840_200)).toBe('≈ 840 KB');
    expect(formatEstimatedBytes(200)).toBe('≈ 1 KB');
    expect(formatEstimatedBytes(0)).toBe('');
  });
});

describe('file names', () => {
  it('starts from the capture name, then the title or domain', () => {
    expect(defaultFileBaseName({ filename: 'laqta-welcome.png' })).toBe('laqta-welcome-edited');
    expect(defaultFileBaseName({ pageTitle: 'My Page: Home!' })).toBe('My-Page-Home-edited');
    expect(defaultFileBaseName({ domain: 'example.com' })).toBe('example.com-edited');
    expect(defaultFileBaseName(null, 42)).toBe('page-capture-42-edited');
  });

  it('cleans what the user types and keeps any script', () => {
    expect(sanitizeFileBaseName('  report/final:v2?  ')).toBe('report-final-v2-');
    expect(sanitizeFileBaseName('لقطة الشاشة')).toBe('لقطة الشاشة');
    expect(sanitizeFileBaseName('shot.PNG')).toBe('shot');
    expect(sanitizeFileBaseName('...hidden')).toBe('hidden');
    expect(sanitizeFileBaseName('name.')).toBe('name');
    expect(sanitizeFileBaseName('a\u0000b')).toBe('a-b');
    expect(sanitizeFileBaseName('   ')).toBe('');
    expect(Array.from(sanitizeFileBaseName('x'.repeat(500)))).toHaveLength(
      MAX_FILE_BASE_NAME_LENGTH
    );
  });

  it('adds the extension the format decides', () => {
    expect(buildDownloadName('Release notes.png', 'fallback', 'jpg')).toBe('Release notes.jpg');
    expect(buildDownloadName('', 'fallback', 'png')).toBe('fallback.png');
    expect(buildDownloadName(undefined, 'fallback', 'webp')).toBe('fallback.webp');
    expect(buildDownloadName('???', 'fallback', 'png')).toBe('fallback.png');
    expect(extensionForFormat('jpeg')).toBe('jpg');
    expect(extensionForMime('image/webp')).toBe('webp');
    expect(extensionForMime('image/png')).toBe('png');
  });
});

describe('output settings model', () => {
  const defaults = toOutputDefaults(defaultSettings);

  it('uses the shared default when nothing is overridden', () => {
    const options = resolveExportOptions(defaults, {});
    expect(options.imageFormat).toBe('png');
    expect(options.frameExportSettings).toEqual(DEFAULT_FRAME_EXPORT_SETTINGS);
    expect(options.quality).toBe(DEFAULT_IMAGE_QUALITY);
    expect(options.size).toEqual({ mode: 'original' });
    expect(options).not.toHaveProperty('copyAs');
    expect(differsFromDefaults(defaults, {})).toBe(false);
  });

  it('keeps the watermark on by default', () => {
    expect(defaults.frameExportSettings.watermarkEnabled).toBe(true);
    expect(toOutputDefaults(undefined).frameExportSettings.watermarkEnabled).toBe(true);
    expect(
      resolveExportOptions(toOutputDefaults({}), {}).frameExportSettings.watermarkEnabled
    ).toBe(true);
  });

  it('follows the popup settings it is given', () => {
    const popup = toOutputDefaults({
      ...defaultSettings,
      imageFormat: 'webp',
      frameExportSettings: { ...DEFAULT_FRAME_EXPORT_SETTINGS, frameEnabled: false },
    });
    const options = resolveExportOptions(popup, {});
    expect(options.imageFormat).toBe('webp');
    expect(options.frameExportSettings.frameEnabled).toBe(false);
  });

  it('overrides one export without touching the default', () => {
    const override = applyExportPatch(
      defaults,
      {},
      {
        imageFormat: 'jpeg',
        frame: { padding: 32, watermarkEnabled: false },
        quality: 80,
        size: { mode: '1x' },
      }
    );
    const options = resolveExportOptions(defaults, override);
    expect(options.imageFormat).toBe('jpeg');
    expect(options.frameExportSettings.padding).toBe(32);
    expect(options.frameExportSettings.watermarkEnabled).toBe(false);
    expect(options.frameExportSettings.backgroundPreset).toBe('dawn');
    expect(options.quality).toBe(80);
    expect(differsFromDefaults(defaults, override)).toBe(true);
    expect(defaults.frameExportSettings.watermarkEnabled).toBe(true);
  });

  it('stops overriding a field set back to the default', () => {
    let override: ExportOverride = applyExportPatch(defaults, {}, { imageFormat: 'jpeg' });
    override = applyExportPatch(defaults, override, { imageFormat: 'png' });
    override = applyExportPatch(defaults, override, { frame: { padding: 32 } });
    override = applyExportPatch(defaults, override, { frame: { padding: 64 } });
    expect(override).toEqual({});
    expect(differsFromDefaults(defaults, override)).toBe(false);
  });

  it('does not count size, quality, copy format or name as a default change', () => {
    const override = applyExportPatch(
      defaults,
      {},
      {
        quality: 50,
        size: { mode: 'custom', customWidth: 800 },
        fileName: 'shot',
      }
    );
    expect(differsFromDefaults(defaults, override)).toBe(false);
    expect(applyExportPatch(defaults, override, { fileName: undefined }).fileName).toBeUndefined();
  });

  it('Make default writes format, frame and watermark, and clears them from the override', () => {
    const override = applyExportPatch(
      defaults,
      {},
      {
        imageFormat: 'webp',
        frame: { frameEnabled: false, watermarkEnabled: false },
        size: { mode: '1x' },
      }
    );
    const patch = makeDefaultPatch(defaults, override);
    expect(patch.imageFormat).toBe('webp');
    expect(patch.frameExportSettings.frameEnabled).toBe(false);
    expect(patch.frameExportSettings.watermarkEnabled).toBe(false);
    expect(Object.keys(patch).sort()).toEqual(['frameExportSettings', 'imageFormat']);

    const rest = withoutDefaultFields(override);
    expect(rest).toEqual({ size: { mode: '1x' } });
    // Once the settings hold the patch, the export is unchanged and nothing differs.
    const newDefaults = toOutputDefaults({ ...defaultSettings, ...patch });
    expect(resolveExportOptions(newDefaults, rest)).toEqual(
      resolveExportOptions(defaults, override)
    );
    expect(differsFromDefaults(newDefaults, rest)).toBe(false);
  });

  it('clamps quality', () => {
    expect(clampQuality(0)).toBe(1);
    expect(clampQuality(150)).toBe(100);
    expect(clampQuality(72.4)).toBe(72);
    expect(clampQuality(Number.NaN)).toBe(DEFAULT_IMAGE_QUALITY);
  });
});

describe('copy format', () => {
  it('always copies PNG, the only image type the clipboard takes', () => {
    expect(COPY_MIME).toBe('image/png');
    expect(imageFormatToMime('jpeg')).toBe('image/jpeg');
    expect(imageFormatToMime('webp')).toBe('image/webp');
    expect(imageFormatToMime('png')).toBe('image/png');
  });
});

describe('frame preview geometry', () => {
  it('has no insets without a frame', () => {
    expect(
      getFrameInsets(1440, 900, { ...DEFAULT_FRAME_EXPORT_SETTINGS, frameEnabled: false }, 1)
    ).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
  });

  it('matches the export layout: padding, toolbar and gutter at the image density', () => {
    const insets = getFrameInsets(2880, 1800, DEFAULT_FRAME_EXPORT_SETTINGS, 2);
    // 64 px padding + 7 px inset gutter, at 2x; the 42 px toolbar on top.
    expect(insets.left).toBe(142);
    expect(insets.right).toBe(142);
    expect(insets.top).toBe(128 + 84);
    expect(insets.bottom).toBe(142);
  });

  it('draws at device resolution, within its pixel budget', () => {
    expect(getPreviewScale(1000, 1000, 0.5, 2)).toBe(1);
    expect(getPreviewScale(20000, 20000, 1, 2) ** 2 * 20000 * 20000).toBeLessThanOrEqual(
      MAX_PREVIEW_PIXELS + 1
    );
  });
});

describe('stage offset with insets', () => {
  it('is unchanged without insets', () => {
    expect(getStageOffset(500, 1000)).toBe(250);
    expect(getStageOffsets(500, 300, 1000, 800)).toEqual({ x: 250, y: 250 });
  });

  it('centres the stage and its frame together', () => {
    // 500 stage + 100 left + 50 right = 650 in 1000: 175 before the frame.
    expect(getStageOffset(500, 1000, 16, 100, 50)).toBe(275);
    expect(getContentSize(500, 1000, 16, 150)).toBe(1000);
  });

  it('starts after the padding and the inset when it overflows', () => {
    expect(getStageOffset(1200, 1000, 16, 100, 50)).toBe(116);
    expect(getContentSize(1200, 1000, 16, 150)).toBe(1382);
  });
});
