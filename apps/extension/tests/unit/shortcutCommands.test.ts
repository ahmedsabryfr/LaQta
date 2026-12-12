import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

const s = vi.hoisted(() => ({
  readSettingsEnvelope: vi.fn(),
  captureCurrentViewport: vi.fn(),
  captureWhateverSequence: vi.fn(),
  captureFullPageNativeAndDownload: vi.fn(),
  triggerRegionCapture: vi.fn(),
  triggerElementCapture: vi.fn(),
  showToast: vi.fn(),
  increment: vi.fn(),
  selectAreaRect: vi.fn(),
  selectElementRect: vi.fn(),
  editSelectedRegion: vi.fn(),
  captureRectAt4k: vi.fn(),
  downloadImage: vi.fn(),
  withDebuggerSession: vi.fn(),
}));

vi.mock('@/shared/settings/storage', () => ({ readSettingsEnvelope: s.readSettingsEnvelope }));
vi.mock('@/background/flows/viewport', () => ({
  captureCurrentViewport: s.captureCurrentViewport,
}));
vi.mock('@/background/flows/fullPage', () => ({
  captureWhateverSequence: s.captureWhateverSequence,
}));
vi.mock('@/background/nativeFullPageCapture', () => ({
  captureFullPageNativeAndDownload: s.captureFullPageNativeAndDownload,
}));
vi.mock('@/background/notifications', () => ({ showToastOnPage: s.showToast }));
vi.mock('@/background/storage', () => ({ incrementScreenshotCount: s.increment }));
vi.mock('@/background/selection', () => ({
  selectAreaRect: s.selectAreaRect,
  selectElementRect: s.selectElementRect,
  editSelectedRegion: s.editSelectedRegion,
}));
vi.mock('@/background/capture/screenshot', () => ({ captureRectAt4k: s.captureRectAt4k }));
vi.mock('@/background/capture/delivery', () => ({ downloadImage: s.downloadImage }));
vi.mock('@/background/capture/pageMetadata', () => ({
  getCapturePageMetadata: vi.fn(async () => ({ filenameTitle: 'T', filenameHost: 'h' })),
}));
vi.mock('@/background/debuggerSession', () => ({ withDebuggerSession: s.withDebuggerSession }));
vi.mock('@/background/device', () => ({
  delay: vi.fn(async () => undefined),
  isSelfDetach: () => false,
}));

import { isKeyboardShortcutsEnabled, registerCommandHandlers } from '@/background/commands';
import { triggerElementCapture, triggerRegionCapture } from '@/background/shortcutCaptures';
import { activeOperations } from '@/background/operations';
import { defaultSettings as DEFAULT_SETTINGS } from '@/shared/settings/schema';
import type { MessageResponse } from '@/types/messages';

/** The structured error code of a failed response; fails the test if `error` is not a payload object. */
const errorCode = (res: MessageResponse): string => {
  expect(typeof res.error).toBe('object');
  if (typeof res.error !== 'object') throw new Error('expected a structured error payload');
  return res.error.code;
};

// The command handler is covered with the real shortcutCaptures replaced; the capture
// helpers are exercised separately below with the real module.
let chromeMock: ChromeMock & {
  commands: { onCommand: { addListener: ReturnType<typeof vi.fn> } };
};
let onCommand: (command: string) => Promise<void>;

const settingsWith = (patch: Record<string, unknown> = {}) => ({
  state: { settings: { ...DEFAULT_SETTINGS, ...patch } },
});

beforeEach(() => {
  chromeMock = installChromeMock() as typeof chromeMock;
  chromeMock.commands = { onCommand: { addListener: vi.fn() } };
  chromeMock.tabs.query.mockResolvedValue([{ id: 7 }]);
  Object.values(s).forEach((fn) => fn.mockReset());
  s.readSettingsEnvelope.mockResolvedValue(settingsWith({ enableKeyboardShortcuts: true }));
  s.showToast.mockResolvedValue(undefined);
  s.increment.mockResolvedValue(undefined);
  s.withDebuggerSession.mockImplementation(
    async (_t: number, _o: unknown, run: (x: unknown) => Promise<unknown>) =>
      run({ target: { tabId: 7 }, originalScroll: null })
  );
  activeOperations.clear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('isKeyboardShortcutsEnabled', () => {
  it('reads the setting', async () => {
    s.readSettingsEnvelope.mockResolvedValue(settingsWith({ enableKeyboardShortcuts: false }));
    await expect(isKeyboardShortcutsEnabled()).resolves.toBe(false);
  });

  it('defaults to enabled when settings cannot be read', async () => {
    s.readSettingsEnvelope.mockRejectedValue(new Error('storage unavailable'));
    await expect(isKeyboardShortcutsEnabled()).resolves.toBe(true);
  });
});

describe('shortcut region / element capture', () => {
  const rect = { x: 1, y: 2, width: 30, height: 40 };

  it('region: captures the edited rect, delivers it, counts it, and releases the tab lock', async () => {
    s.selectAreaRect.mockResolvedValue(rect);
    s.editSelectedRegion.mockResolvedValue({ rect, action: 'copy' });
    s.captureRectAt4k.mockResolvedValue({ base64: 'B', width: 60, height: 80 });
    const res = await triggerRegionCapture(7, { imageFormat: 'png' });
    expect(res).toEqual({ ok: true });
    expect(s.downloadImage.mock.calls[0][3]).toMatchObject({ outputAction: 'copy', tabId: 7 });
    expect(s.increment).toHaveBeenCalledTimes(1);
    expect(activeOperations.has(7)).toBe(false);
  });

  it('region: a cancelled selection returns an info error with a toast and nothing captured', async () => {
    s.selectAreaRect.mockResolvedValue(null);
    const res = await triggerRegionCapture(7);
    expect(res.ok).toBe(false);
    expect(errorCode(res)).toBe('SELECTION_CANCELLED');
    expect(s.captureRectAt4k).not.toHaveBeenCalled();
    expect(s.showToast).toHaveBeenCalledWith(7, expect.objectContaining({ variant: 'info' }));
    expect(s.increment).not.toHaveBeenCalled();
    expect(activeOperations.has(7)).toBe(false);
  });

  it('region: a cancelled edit step also aborts', async () => {
    s.selectAreaRect.mockResolvedValue(rect);
    s.editSelectedRegion.mockResolvedValue(null);
    expect(errorCode(await triggerRegionCapture(7))).toBe('SELECTION_CANCELLED');
    expect(s.captureRectAt4k).not.toHaveBeenCalled();
  });

  it('region: refuses to start while another capture runs on the tab', async () => {
    activeOperations.set(7, { cancelled: false, type: 'busy' });
    const res = await triggerRegionCapture(7);
    expect(res.ok).toBe(false);
    expect(s.withDebuggerSession).not.toHaveBeenCalled();
    // must not release the other operation's lock
    expect(activeOperations.get(7)?.type).toBe('busy');
  });

  it('region: failure toasts an error and releases the lock', async () => {
    s.selectAreaRect.mockResolvedValue(rect);
    s.editSelectedRegion.mockResolvedValue({ rect });
    s.captureRectAt4k.mockRejectedValue(new Error('gpu'));
    const res = await triggerRegionCapture(7);
    expect(res.ok).toBe(false);
    expect(s.showToast).toHaveBeenCalledWith(7, expect.objectContaining({ variant: 'error' }));
    expect(activeOperations.has(7)).toBe(false);
  });

  it('element: downgrades annotate when annotating is not allowed', async () => {
    s.selectElementRect.mockResolvedValue(rect);
    s.editSelectedRegion.mockResolvedValue({ rect, action: 'annotate' });
    s.captureRectAt4k.mockResolvedValue({ base64: 'B', width: 1, height: 1 });
    await triggerElementCapture(7, { allowEditInSelection: false });
    expect(s.downloadImage.mock.calls[0][3].outputAction).toBe('download');
    s.downloadImage.mockClear();
    await triggerElementCapture(7, {});
    expect(s.downloadImage.mock.calls[0][3].outputAction).toBe('annotate');
  });

  it('element: a cancelled pick aborts cleanly', async () => {
    s.selectElementRect.mockResolvedValue(null);
    const res = await triggerElementCapture(7);
    expect(errorCode(res)).toBe('SELECTION_CANCELLED');
    expect(activeOperations.has(7)).toBe(false);
  });
});

describe('keyboard command handler', () => {
  beforeEach(() => {
    registerCommandHandlers();
    onCommand = chromeMock.commands.onCommand.addListener.mock.calls[0][0];
  });

  it('tells the user on the page when shortcuts are turned off, and captures nothing', async () => {
    s.readSettingsEnvelope.mockResolvedValue(settingsWith({ enableKeyboardShortcuts: false }));
    await onCommand('viewport-screenshot');
    expect(s.captureCurrentViewport).not.toHaveBeenCalled();
    expect(s.showToast).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ variant: 'info', message: expect.stringContaining('turned off') })
    );
  });

  it('uses the tab Chrome reports instead of querying, so the activeTab grant matches', async () => {
    s.captureCurrentViewport.mockResolvedValue({});
    const listener = onCommand as unknown as (c: string, t: { id: number }) => Promise<void>;
    await listener('viewport-screenshot', { id: 42 });
    expect(chromeMock.tabs.query).not.toHaveBeenCalled();
    expect(s.captureCurrentViewport.mock.calls[0][0]).toBe(42);
  });

  it('does nothing when there is no active tab', async () => {
    chromeMock.tabs.query.mockResolvedValue([]);
    await onCommand('viewport-screenshot');
    expect(s.captureCurrentViewport).not.toHaveBeenCalled();
    chromeMock.tabs.query.mockResolvedValue([{}]);
    await onCommand('viewport-screenshot');
    expect(s.captureCurrentViewport).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalled();
  });

  it('ignores unknown commands without capturing or toasting', async () => {
    await onCommand('some-other-command');
    expect(s.captureCurrentViewport).not.toHaveBeenCalled();
    expect(s.showToast).not.toHaveBeenCalled();
    expect(s.increment).not.toHaveBeenCalled();
  });

  it('viewport: uses the saved settings, holds the lock while running, and counts the capture', async () => {
    s.readSettingsEnvelope.mockResolvedValue(
      settingsWith({
        enableKeyboardShortcuts: true,
        imageFormat: 'webp',
        prefix: 'p',
        singleCaptureDefaultAction: 'copy',
        delayMs: 250,
      })
    );
    s.captureCurrentViewport.mockImplementation(async () => {
      expect(activeOperations.has(7)).toBe(true);
      return {};
    });
    await onCommand('viewport-screenshot');
    expect(s.captureCurrentViewport.mock.calls[0][1]).toMatchObject({
      imageFormat: 'webp',
      prefix: 'p',
      outputAction: 'copy',
      delayMs: 250,
    });
    expect(s.increment).toHaveBeenCalledTimes(1);
    expect(activeOperations.has(7)).toBe(false);
  });

  it('viewport: defaults the output action to download', async () => {
    s.captureCurrentViewport.mockResolvedValue({});
    await onCommand('viewport-screenshot');
    expect(s.captureCurrentViewport.mock.calls[0][1].outputAction).toBe('download');
  });

  it('region and element shortcuts delegate to their triggers with the tab', async () => {
    // the real triggers run here; selection returns null so they abort quickly
    s.selectAreaRect.mockResolvedValue(null);
    s.selectElementRect.mockResolvedValue(null);
    await onCommand('region-screenshot');
    await onCommand('element-screenshot');
    expect(s.selectAreaRect).toHaveBeenCalledWith(7);
    expect(s.selectElementRect).toHaveBeenCalledWith(7);
  });

  it('full page: uses the high-quality sequential path when enabled, forcing past the size warning', async () => {
    s.readSettingsEnvelope.mockResolvedValue(
      settingsWith({ enableKeyboardShortcuts: true, highQualityFullPage: true, delayMs: 100 })
    );
    s.captureWhateverSequence.mockResolvedValue({ combined: true });
    await onCommand('fullpage-screenshot');
    expect(s.captureFullPageNativeAndDownload).not.toHaveBeenCalled();
    const opts = s.captureWhateverSequence.mock.calls[0][1];
    expect(opts.forceProceed).toBe(true);
    expect(opts.delayMs).toBe(500); // floor of 500ms
    expect(s.increment).toHaveBeenCalledTimes(1);
  });

  it('full page: uses native capture otherwise, without forcing past size warnings', async () => {
    s.readSettingsEnvelope.mockResolvedValue(
      settingsWith({ enableKeyboardShortcuts: true, highQualityFullPage: false, delayMs: 900 })
    );
    s.captureFullPageNativeAndDownload.mockResolvedValue({ combined: true });
    await onCommand('fullpage-screenshot');
    expect(s.captureWhateverSequence).not.toHaveBeenCalled();
    const opts = s.captureFullPageNativeAndDownload.mock.calls[0][1];
    expect(opts.forceProceed).toBeUndefined();
    expect(opts.delayMs).toBe(900);
  });

  it('full page: a size warning toasts the dimensions and is not counted as a capture', async () => {
    s.readSettingsEnvelope.mockResolvedValue(
      settingsWith({ enableKeyboardShortcuts: true, highQualityFullPage: false })
    );
    s.captureFullPageNativeAndDownload.mockResolvedValue({
      warning: { estimatedWidth: 3000, estimatedHeight: 90000, estimatedMegapixels: 270 },
    });
    await onCommand('fullpage-screenshot');
    expect(s.showToast).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        variant: 'warning',
        message: expect.stringContaining('3000x90000'),
      })
    );
    expect(s.increment).not.toHaveBeenCalled();
  });

  it('a failing capture toasts to the tab, does not count, and releases the lock', async () => {
    s.captureCurrentViewport.mockRejectedValue(new Error('boom'));
    await onCommand('viewport-screenshot');
    expect(s.showToast).toHaveBeenCalledWith(7, expect.objectContaining({ variant: 'error' }));
    expect(s.increment).not.toHaveBeenCalled();
    expect(activeOperations.has(7)).toBe(false);
  });
});
