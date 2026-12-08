import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FRAME_EXPORT_SETTINGS, type FrameExportSettings } from '@/types/settings';

const updateSetting = vi.fn();
let storedFrameSettings: FrameExportSettings | undefined;

vi.mock('react', () => ({
  useCallback: <T>(fn: T) => fn,
  useMemo: <T>(fn: () => T) => fn(),
}));

vi.mock('@/store/settingsStore', () => ({
  default: (selector: (state: unknown) => unknown) =>
    selector({
      settings: { frameExportSettings: storedFrameSettings },
      updateSetting,
      hydration: { status: 'ready' },
    }),
}));

const { default: useFrameExportSettings } = await import('@/ui/hooks/useFrameExportSettings');

describe('useFrameExportSettings watermark toggle', () => {
  beforeEach(() => {
    updateSetting.mockClear();
    storedFrameSettings = { ...DEFAULT_FRAME_EXPORT_SETTINGS };
  });

  it('is on by default', () => {
    expect(useFrameExportSettings().frameSettings.watermarkEnabled).toBe(true);
  });

  it('turning it off stores watermarkEnabled false', () => {
    useFrameExportSettings().setWatermarkEnabled(false);
    expect(updateSetting).toHaveBeenCalledWith(
      'frameExportSettings',
      expect.objectContaining({ watermarkEnabled: false })
    );
    expect('watermarkDisabledUntil' in updateSetting.mock.calls[0][1]).toBe(false);
  });

  it('turning it back on stores watermarkEnabled true', () => {
    storedFrameSettings = { ...DEFAULT_FRAME_EXPORT_SETTINGS, watermarkEnabled: false };
    const hook = useFrameExportSettings();
    expect(hook.frameSettings.watermarkEnabled).toBe(false);
    hook.setWatermarkEnabled(true);
    expect(updateSetting).toHaveBeenCalledWith(
      'frameExportSettings',
      expect.objectContaining({ watermarkEnabled: true })
    );
  });
});
