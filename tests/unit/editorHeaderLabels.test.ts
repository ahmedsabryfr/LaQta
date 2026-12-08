import { describe, expect, it } from 'vitest';
import { formatExportSummary, formatSourceLabel } from '@/pages/editor/header/headerLabels';
import { DEFAULT_FRAME_EXPORT_SETTINGS } from '@/types/settings';

describe('formatSourceLabel', () => {
  it('joins size, density and domain', () => {
    expect(
      formatSourceLabel({ width: 2880, height: 1800, density: 2, domain: 'example.com' })
    ).toBe('2880 × 1800 · 2× · example.com');
  });

  it('rounds an odd density and leaves out what is unknown', () => {
    expect(formatSourceLabel({ width: 1500, height: 900, density: 1.25 })).toBe(
      '1500 × 900 · 1.25×'
    );
    expect(formatSourceLabel({ width: 800, height: 600, density: 1.3333333 })).toBe(
      '800 × 600 · 1.33×'
    );
    expect(formatSourceLabel({ width: 800, height: 600, domain: '  ' })).toBe('800 × 600');
    expect(formatSourceLabel({ width: 0, height: 0, density: Number.NaN })).toBe('');
  });
});

describe('formatExportSummary', () => {
  const frameOff = { ...DEFAULT_FRAME_EXPORT_SETTINGS, frameEnabled: false };

  it('names the format and whether the frame is on', () => {
    expect(formatExportSummary({ imageFormat: 'png', frameExportSettings: frameOff })).toBe(
      'PNG · frame off'
    );
    expect(
      formatExportSummary({
        imageFormat: 'jpeg',
        frameExportSettings: DEFAULT_FRAME_EXPORT_SETTINGS,
      })
    ).toBe('JPEG · frame on');
  });

  it('includes the output size when there is an image', () => {
    expect(
      formatExportSummary(
        { imageFormat: 'webp', frameExportSettings: frameOff },
        { width: 1440, height: 900 }
      )
    ).toBe('WEBP · 1440 × 900 · frame off');
  });
});
