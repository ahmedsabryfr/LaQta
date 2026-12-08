import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentMessageType } from '@/shared/messageTypes';
import { SETTINGS_MUTATE_MESSAGE, SETTINGS_READ_MESSAGE } from '@/shared/settings/messages';
import { SETTINGS_STORAGE_KEY } from '@/shared/settings/storageKey';
import { createInitialSettingsEnvelope } from '@/shared/settings/schema';
import { registerSettingsCoordinator } from '@/background/settingsCoordinator';
import { showToastOnPage } from '@/background/notifications';
import { incrementScreenshotCount } from '@/background/storage';
import { getFrameExportSettings } from '@/background/settingsAccess';
import { registerInstallWelcomeHandler } from '@/background/onboarding';
import {
  clearCaptureProgressSession,
  updateCaptureProgressSession,
} from '@/background/captureProgress';
import { DEFAULT_FRAME_EXPORT_SETTINGS } from '@/types/settings';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

let chromeMock: ChromeMock;
let store: Record<string, unknown>;
let session: Record<string, unknown>;

beforeEach(() => {
  chromeMock = installChromeMock();
  store = {};
  session = {};
  const area = (data: Record<string, unknown>) => ({
    get: vi.fn(async (key: string) => (key in data ? { [key]: data[key] } : {})),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    }),
    remove: vi.fn(async (key: string) => {
      delete data[key];
    }),
  });
  (chromeMock as unknown as Record<string, unknown>).storage = {
    local: area(store),
    session: area(session),
  };
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('settings coordinator listener', () => {
  const call = async (
    message: unknown,
    sender: Record<string, unknown> = { id: 'test-extension-id' }
  ) => {
    registerSettingsCoordinator();
    const listener = chromeMock.runtime.onMessage.listeners.at(-1)!;
    const sendResponse = vi.fn();
    const keepOpen = listener(message, sender, sendResponse);
    if (keepOpen) await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
    return { keepOpen, sendResponse };
  };

  it('ignores unrelated messages so other listeners can answer them', async () => {
    const { keepOpen, sendResponse } = await call({ type: 'something-else' });
    expect(keepOpen).toBe(false);
    expect(sendResponse).not.toHaveBeenCalled();
    expect((await call(null)).keepOpen).toBe(false);
  });

  it('answers a read with the stored envelope (defaults when empty)', async () => {
    const { sendResponse } = await call({ type: SETTINGS_READ_MESSAGE });
    const response = sendResponse.mock.calls[0][0];
    expect(response.ok).toBe(true);
    expect(response.envelope.state.settings.imageFormat).toBeTruthy();
  });

  it('applies a patch mutation, bumps the revision, persists, and echoes the source id', async () => {
    store[SETTINGS_STORAGE_KEY] = createInitialSettingsEnvelope();
    const before = (store[SETTINGS_STORAGE_KEY] as { revision: number }).revision;
    const { sendResponse } = await call({
      type: SETTINGS_MUTATE_MESSAGE,
      mutationId: 'm1',
      sourceId: 'popup',
      mutation: { type: 'patch', patch: { imageFormat: 'webp' } },
    });
    const response = sendResponse.mock.calls[0][0];
    expect(response.ok).toBe(true);
    expect(response.envelope.revision).toBe(before + 1);
    expect(response.envelope.updatedBy).toBe('popup');
    expect(
      (store[SETTINGS_STORAGE_KEY] as { state: { settings: { imageFormat: string } } }).state
        .settings.imageFormat
    ).toBe('webp');
  });

  it('refuses to let a patch overwrite the screenshot counter', async () => {
    await call({
      type: SETTINGS_MUTATE_MESSAGE,
      mutationId: 'm1',
      sourceId: 'popup',
      mutation: { type: 'patch', patch: { screenshotCount: 9999 } },
    });
    const saved = store[SETTINGS_STORAGE_KEY] as {
      state: { settings: { screenshotCount: number } };
    };
    expect(saved.state.settings.screenshotCount).not.toBe(9999);
  });

  it('reports a storage failure as ok:false with the message instead of hanging', async () => {
    (chromeMock as unknown as { storage: { local: { get: unknown } } }).storage.local.get = vi.fn(
      async () => {
        throw new Error('disk full');
      }
    );
    const { sendResponse } = await call({ type: SETTINGS_READ_MESSAGE });
    expect(sendResponse.mock.calls[0][0]).toEqual({ ok: false, error: 'disk full' });
  });

  describe('mutation sender checks', () => {
    const mutation = {
      type: SETTINGS_MUTATE_MESSAGE,
      mutationId: 'm1',
      sourceId: 'x',
      mutation: { type: 'patch', patch: { imageFormat: 'webp' } },
    };
    const saved = () =>
      (store[SETTINGS_STORAGE_KEY] as { state?: { settings: { imageFormat: string } } } | undefined)
        ?.state?.settings.imageFormat;

    it('allows an extension page (popup) to write', async () => {
      const { sendResponse } = await call(mutation, {
        id: 'test-extension-id',
        url: 'chrome-extension://test-extension-id/popup.html',
      });
      expect(sendResponse.mock.calls[0][0].ok).toBe(true);
      expect(saved()).toBe('webp');
    });

    it('allows an extension page opened in a tab (the editor) to write', async () => {
      const { sendResponse } = await call(mutation, {
        id: 'test-extension-id',
        tab: { id: 3 },
        url: 'chrome-extension://test-extension-id/editor.html',
      });
      expect(sendResponse.mock.calls[0][0].ok).toBe(true);
    });

    it('rejects a content script (tab sender with an http url) with an error, not a hang', async () => {
      const { keepOpen, sendResponse } = await call(mutation, {
        id: 'test-extension-id',
        tab: { id: 3 },
        url: 'https://example.com/page',
      });
      expect(keepOpen).toBe(false);
      expect(sendResponse.mock.calls[0][0]).toEqual({
        ok: false,
        error: 'Untrusted message sender',
      });
      expect(saved()).toBeUndefined();
    });

    it('rejects a foreign extension id', async () => {
      const { sendResponse } = await call(mutation, {
        id: 'other-extension',
        url: 'chrome-extension://other-extension/x.html',
      });
      expect(sendResponse.mock.calls[0][0].ok).toBe(false);
      expect(saved()).toBeUndefined();
    });

    it('still answers reads from a content script', async () => {
      const { sendResponse } = await call(
        { type: SETTINGS_READ_MESSAGE },
        { id: 'test-extension-id', tab: { id: 3 }, url: 'https://example.com/' }
      );
      expect(sendResponse.mock.calls[0][0].ok).toBe(true);
    });
  });
});

describe('incrementScreenshotCount', () => {
  it('adds to the stored counter, serializing concurrent increments without losing any', async () => {
    store[SETTINGS_STORAGE_KEY] = createInitialSettingsEnvelope();
    const start = (
      store[SETTINGS_STORAGE_KEY] as { state: { settings: { screenshotCount: number } } }
    ).state.settings.screenshotCount;
    await Promise.all([
      incrementScreenshotCount(),
      incrementScreenshotCount(2),
      incrementScreenshotCount(),
    ]);
    const end = (
      store[SETTINGS_STORAGE_KEY] as { state: { settings: { screenshotCount: number } } }
    ).state.settings.screenshotCount;
    expect(end - start).toBe(4);
  });

  it('never throws when storage fails (a counter must not fail a capture)', async () => {
    (chromeMock as unknown as { storage: { local: { get: unknown } } }).storage.local.get = vi.fn(
      async () => {
        throw new Error('quota');
      }
    );
    await expect(incrementScreenshotCount()).resolves.toBeUndefined();
  });
});

describe('getFrameExportSettings', () => {
  it('returns defaults when storage cannot be read', async () => {
    (chromeMock as unknown as { storage: { local: { get: unknown } } }).storage.local.get = vi.fn(
      async () => {
        throw new Error('nope');
      }
    );
    await expect(getFrameExportSettings()).resolves.toEqual(DEFAULT_FRAME_EXPORT_SETTINGS);
  });

  it('returns the stored frame settings', async () => {
    const env = createInitialSettingsEnvelope();
    env.state.settings.frameExportSettings = {
      ...DEFAULT_FRAME_EXPORT_SETTINGS,
      theme: 'light',
    };
    store[SETTINGS_STORAGE_KEY] = env;
    expect((await getFrameExportSettings()).theme).toBe('light');
  });
});

describe('showToastOnPage', () => {
  it('sends the toast to the tab with default variant and duration', async () => {
    chromeMock.tabs.sendMessage.mockResolvedValue({ ok: true });
    await showToastOnPage(3, { message: 'Saved' });
    expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(3, {
      type: ContentMessageType.ShowToast,
      message: 'Saved',
      variant: 'success',
      duration: 2600,
    });
  });

  it('is a no-op without a tab or message', async () => {
    await showToastOnPage(0, { message: 'x' });
    await showToastOnPage(3, { message: '' });
    expect(chromeMock.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it('swallows failures: a toast must never break a capture', async () => {
    chromeMock.tabs.sendMessage.mockRejectedValue(new Error('Receiving end does not exist'));
    await expect(showToastOnPage(3, { message: 'Saved' })).resolves.toBeUndefined();
  });
});

describe('install welcome handler', () => {
  it('opens the welcome page on install only', () => {
    const listeners: Array<(d: { reason: string }) => void> = [];
    (chromeMock.runtime as unknown as Record<string, unknown>).onInstalled = {
      addListener: (fn: (d: { reason: string }) => void) => listeners.push(fn),
    };
    (chromeMock.tabs as unknown as Record<string, unknown>).create = vi.fn();
    registerInstallWelcomeHandler();
    listeners[0]({ reason: 'update' });
    listeners[0]({ reason: 'chrome_update' });
    expect(chromeMock.tabs.create as unknown as ReturnType<typeof vi.fn>).not.toHaveBeenCalled();
    listeners[0]({ reason: 'install' });
    expect(chromeMock.tabs.create as unknown as ReturnType<typeof vi.fn>).toHaveBeenCalledWith({
      url: 'chrome-extension://test-extension-id/welcome.html',
    });
  });
});

describe('capture progress session', () => {
  const key = 'laqta-offscreen-capture-progress';

  it('creates progress state and keeps its start time across updates', async () => {
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1000).mockReturnValue(5000);
    await updateCaptureProgressSession('a', 1, 10);
    await updateCaptureProgressSession('a', 2, 10);
    expect(session[key]).toMatchObject({
      captureId: 'a',
      tilesComplete: 2,
      total: 10,
      startedAt: 1000,
      captureInProgress: true,
    });
  });

  it('ignores updates from a different (stale) capture', async () => {
    await updateCaptureProgressSession('a', 1, 10);
    await updateCaptureProgressSession('b', 9, 10);
    expect(session[key]).toMatchObject({ captureId: 'a', tilesComplete: 1 });
  });

  it('only clears its own capture when an id is given, and clears everything otherwise', async () => {
    await updateCaptureProgressSession('a', 1, 10);
    await clearCaptureProgressSession('b');
    expect(session[key]).toBeDefined();
    await clearCaptureProgressSession('a');
    expect(session[key]).toBeUndefined();
    await updateCaptureProgressSession('c', 1, 2);
    await clearCaptureProgressSession();
    expect(session[key]).toBeUndefined();
  });
});
