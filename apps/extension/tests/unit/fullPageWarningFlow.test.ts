import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundMessageType } from '@/shared/messageTypes';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';
import type { FullPageCaptureWarning } from '@/types/capture';

const m = vi.hoisted(() => ({
  sendRuntime: vi.fn(),
  sendTab: vi.fn(),
}));

vi.mock('@/shared/messaging', () => ({
  sendRuntimeMessageWithTimeout: m.sendRuntime,
  sendTabMessageWithTimeout: m.sendTab,
}));

import { createFullPageCaptureActions } from '@/pages/popup/hooks/capture/createFullPageCaptureActions';
import type { CaptureContext } from '@/pages/popup/hooks/capture/captureContext';
import {
  STILL_TOO_LARGE_MESSAGE,
  proceedWithWarning,
  switchToStandardFromWarning,
  type FullPageWarningRetryDeps,
} from '@/pages/popup/components/capture-buttons/fullPageWarningRetry';

const WARNING: FullPageCaptureWarning = {
  kind: 'full-page-warning',
  totalHeight: 60_021,
  estimatedWidth: 1_280,
  estimatedHeight: 60_021,
  estimatedMegapixels: 76.8,
  captureScale: 1,
};

const warningResponse = { ok: true, result: { warning: WARNING } };

const makeContext = (highQualityFullPage: boolean) => {
  const ctx = {
    settings: {
      highQualityFullPage,
      imageFormat: 'png',
      delayMs: 0,
      prefix: 'laqta',
      breakpoints: [{ width: 1280, height: 800 }],
    },
    getQualityPreset: () => ({ qualityPreset: 'high', imageQuality: 0.92 }),
    ui: {},
    setIsCapturing: vi.fn(),
    showToast: vi.fn(),
    reportError: vi.fn(),
  };
  return ctx as unknown as CaptureContext & typeof ctx;
};

let chromeMock: ChromeMock;
const closeWindow = vi.fn();

beforeEach(() => {
  chromeMock = installChromeMock();
  chromeMock.tabs.query.mockResolvedValue([{ id: 7 }]);
  m.sendRuntime.mockReset();
  m.sendTab.mockReset().mockResolvedValue({ ok: true });
  closeWindow.mockReset();
  vi.stubGlobal('window', { close: closeWindow });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('full-page capture on the standard path', () => {
  it('tags the first warning as standard and retries with forceProceed', async () => {
    const actions = createFullPageCaptureActions(makeContext(false));

    m.sendRuntime.mockResolvedValueOnce(warningResponse);
    const warning = await actions.handleWhateverCapture('download');
    expect(warning).toMatchObject({ source: 'standard', totalHeight: 60_021 });
    expect(m.sendRuntime.mock.calls[0][0]).toMatchObject({
      type: BackgroundMessageType.CaptureFullPageNative,
      options: { forceProceed: false },
    });

    m.sendRuntime.mockResolvedValueOnce({ ok: true, result: { method: 'native' } });
    expect(await actions.handleWhateverCapture('download', true)).toBeNull();
    expect(m.sendRuntime.mock.calls[1][0]).toMatchObject({
      type: BackgroundMessageType.CaptureFullPageNative,
      options: { forceProceed: true, outputAction: 'download' },
    });
  });

  it('copy checks the size before closing the popup, then dispatches with forceProceed', async () => {
    const actions = createFullPageCaptureActions(makeContext(false));

    m.sendRuntime.mockResolvedValueOnce(warningResponse);
    const warning = await actions.handleWhateverCapture('copy');
    expect(warning?.source).toBe('standard');
    expect(m.sendRuntime.mock.calls[0][0]).toMatchObject({
      options: { preflightOnly: true, outputAction: 'copy' },
    });
    expect(closeWindow).not.toHaveBeenCalled();
    expect(chromeMock.runtime.sendMessage).not.toHaveBeenCalled();

    // Proceed anyway: no second check, the capture is dispatched and the popup closes.
    await actions.handleWhateverCapture('copy', true);
    expect(m.sendRuntime).toHaveBeenCalledTimes(1);
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: BackgroundMessageType.CaptureFullPageNative,
        options: expect.objectContaining({ forceProceed: true, notifyOnError: true }),
      })
    );
    expect(closeWindow).toHaveBeenCalled();
  });

  it('copy of a page within the limits checks once, then captures', async () => {
    const actions = createFullPageCaptureActions(makeContext(true));
    m.sendRuntime.mockResolvedValueOnce({ ok: true, result: { preflight: 'clear' } });

    expect(await actions.handleWhateverCapture('copy')).toBeNull();
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: BackgroundMessageType.CaptureFullPageSequential,
        options: expect.objectContaining({ forceProceed: true }),
      })
    );
    expect(closeWindow).toHaveBeenCalled();
  });

  it('tags high-quality warnings, including breakpoint ones', async () => {
    const actions = createFullPageCaptureActions(makeContext(true));
    m.sendRuntime.mockResolvedValue(warningResponse);

    expect((await actions.handleWhateverCapture('annotate'))?.source).toBe('high-quality');
    expect((await actions.handleFullPageAllCapture())?.source).toBe('high-quality');
    await actions.handleFullPageAllCapture(true);
    expect(m.sendRuntime.mock.calls[2][0]).toMatchObject({
      type: BackgroundMessageType.CaptureFullPageBreakpoints,
      options: { forceProceed: true },
    });
  });
});

describe('full-page warning buttons', () => {
  const makeDeps = () => ({
    handleWhateverCapture: vi.fn<FullPageWarningRetryDeps['handleWhateverCapture']>(
      async () => null
    ),
    handleFullPageAllCapture: vi.fn<FullPageWarningRetryDeps['handleFullPageAllCapture']>(
      async () => null
    ),
    showToast: vi.fn<FullPageWarningRetryDeps['showToast']>(),
    setPendingFullPageWarning: vi.fn<FullPageWarningRetryDeps['setPendingFullPageWarning']>(),
  });

  it('proceeds on the standard path when the warning came from it', async () => {
    const deps = makeDeps();
    await proceedWithWarning(
      {
        warning: { ...WARNING, source: 'standard' },
        captureType: 'single',
        outputAction: 'copy',
      },
      deps
    );
    expect(deps.handleWhateverCapture).toHaveBeenCalledWith('copy', true, true);
    expect(deps.showToast).not.toHaveBeenCalled();
  });

  it('surfaces a warning that comes back after proceeding', async () => {
    const deps = makeDeps();
    deps.handleFullPageAllCapture.mockResolvedValue({ ...WARNING, source: 'high-quality' });
    await proceedWithWarning(
      {
        warning: { ...WARNING, source: 'high-quality' },
        captureType: 'breakpoint',
        outputAction: 'download',
      },
      deps
    );
    expect(deps.handleFullPageAllCapture).toHaveBeenCalledWith(true, false);
    expect(deps.showToast).toHaveBeenCalledWith(STILL_TOO_LARGE_MESSAGE, 'error', {
      duration: 4500,
    });
  });

  it('asks again when "Use standard" is too large for the standard path too', async () => {
    const deps = makeDeps();
    const standardWarning = { ...WARNING, source: 'standard' as const };
    deps.handleWhateverCapture.mockResolvedValue(standardWarning);
    const context = {
      warning: { ...WARNING, source: 'high-quality' as const },
      captureType: 'single' as const,
      outputAction: 'download' as const,
    };
    await switchToStandardFromWarning(context, deps);
    expect(deps.handleWhateverCapture).toHaveBeenCalledWith('download', false, true);
    expect(deps.setPendingFullPageWarning).toHaveBeenCalledWith({
      ...context,
      warning: standardWarning,
    });
  });
});
