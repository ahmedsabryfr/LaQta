// Minimal, resettable `chrome` API mock shared by background/content unit tests.
import { vi } from 'vitest';

type Listener = (...args: unknown[]) => unknown;

export interface ChromeMock {
  runtime: {
    lastError: { message: string } | undefined;
    sendMessage: ReturnType<typeof vi.fn>;
    getURL: ReturnType<typeof vi.fn>;
    getManifest: ReturnType<typeof vi.fn>;
    onMessage: { addListener: ReturnType<typeof vi.fn>; listeners: Listener[] };
    id: string;
  };
  tabs: {
    sendMessage: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    query: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  storage: {
    /** Backing data for `storage.local`; tests may read or seed it directly. */
    data: Record<string, unknown>;
    local: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };
  };
  management: { getSelf: ReturnType<typeof vi.fn> };
  scripting: { executeScript: ReturnType<typeof vi.fn> };
  debugger: {
    attach: ReturnType<typeof vi.fn>;
    detach: ReturnType<typeof vi.fn>;
    sendCommand: ReturnType<typeof vi.fn>;
  };
}

/** Installs a fresh `chrome` global whose APIs resolve immediately. */
export const installChromeMock = (): ChromeMock => {
  const listeners: Listener[] = [];
  const data: Record<string, unknown> = {};
  const mock: ChromeMock = {
    runtime: {
      lastError: undefined,
      id: 'test-extension-id',
      sendMessage: vi.fn(async () => undefined),
      getManifest: vi.fn(() => ({ version: '1.0.0' })),
      getURL: vi.fn((path: string) => `chrome-extension://test-extension-id/${path}`),
      onMessage: {
        listeners,
        addListener: vi.fn((l: Listener) => {
          listeners.push(l);
        }),
      },
    },
    tabs: {
      sendMessage: vi.fn(async () => undefined),
      get: vi.fn(async (tabId: number) => ({ id: tabId })),
      query: vi.fn(async () => []),
      create: vi.fn(async () => ({})),
    },
    storage: {
      data,
      local: {
        get: vi.fn(async (key: string) => (key in data ? { [key]: data[key] } : {})),
        set: vi.fn(async (items: Record<string, unknown>) => {
          Object.assign(data, items);
        }),
      },
    },
    management: { getSelf: vi.fn(async () => ({ installType: 'normal' })) },
    scripting: { executeScript: vi.fn(async () => [{ result: undefined }]) },
    debugger: {
      attach: vi.fn(async () => undefined),
      detach: vi.fn(async () => undefined),
      sendCommand: vi.fn(async () => ({})),
    },
  };
  vi.stubGlobal('chrome', mock);
  return mock;
};
