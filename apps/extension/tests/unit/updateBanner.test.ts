import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock } from '../helpers/chromeMock';
import {
  isRestartPending,
  parseManifestVersion,
  readDiskVersion,
  selectUpdateBanner,
} from '@/pages/popup/lib/updateBanner';
import type { AvailableUpdate } from '@/ui/lib/updateCheck';

const UPDATE: AvailableUpdate = {
  version: '2.2.0',
  url: 'https://github.com/ahmedsabryfr/LaQta/releases/tag/v2.2.0',
  downloadUrl: null,
  digest: null,
};

describe('parseManifestVersion', () => {
  it('reads an X.Y.Z version', () => {
    expect(parseManifestVersion({ version: '2.2.0', name: 'LaQta' })).toBe('2.2.0');
  });

  it.each([null, 'x', 7, {}, { version: 3 }, { version: '2.2' }, { version: '2.2.0-beta' }])(
    'returns null for %j',
    (value) => {
      expect(parseManifestVersion(value)).toBeNull();
    }
  );
});

describe('isRestartPending', () => {
  it('is true only when the disk version is newer than the running one', () => {
    expect(isRestartPending('2.2.0', '2.1.0')).toBe(true);
    expect(isRestartPending('2.1.0', '2.1.0')).toBe(false);
    expect(isRestartPending('2.0.0', '2.1.0')).toBe(false);
    expect(isRestartPending(null, '2.1.0')).toBe(false);
  });
});

describe('readDiskVersion', () => {
  beforeEach(() => {
    installChromeMock();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches the packaged manifest.json without the cache and returns its version', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ version: '2.2.0' }) }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(readDiskVersion()).resolves.toBe('2.2.0');
    expect(fetchMock).toHaveBeenCalledWith('chrome-extension://test-extension-id/manifest.json', {
      cache: 'no-store',
    });
  });

  it('returns null on a failed response, bad JSON or a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({ version: '2.2.0' }) }))
    );
    await expect(readDiskVersion()).resolves.toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => {
          throw new SyntaxError('bad');
        },
      }))
    );
    await expect(readDiskVersion()).resolves.toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    await expect(readDiskVersion()).resolves.toBeNull();
  });
});

describe('selectUpdateBanner', () => {
  const base = {
    diskVersion: null,
    runningVersion: '2.1.0',
    update: null,
    restartDismissed: false,
  };

  it('shows nothing when nothing is new', () => {
    expect(selectUpdateBanner(base)).toBeNull();
    expect(selectUpdateBanner({ ...base, diskVersion: '2.1.0' })).toBeNull();
  });

  it('shows the download banner for an available release', () => {
    expect(selectUpdateBanner({ ...base, update: UPDATE })).toEqual({
      kind: 'available',
      update: UPDATE,
    });
    expect(selectUpdateBanner({ ...base, update: UPDATE, diskVersion: '2.1.0' })?.kind).toBe(
      'available'
    );
  });

  it('shows Restart when the files on disk are newer than the running version', () => {
    expect(selectUpdateBanner({ ...base, diskVersion: '2.2.0' })).toEqual({
      kind: 'restart',
      version: '2.2.0',
    });
  });

  it('prefers Restart over Download when both apply', () => {
    expect(selectUpdateBanner({ ...base, diskVersion: '2.2.0', update: UPDATE })).toEqual({
      kind: 'restart',
      version: '2.2.0',
    });
  });

  it('hides the restart prompt once dismissed, without falling back to Download', () => {
    expect(
      selectUpdateBanner({
        ...base,
        diskVersion: '2.2.0',
        update: UPDATE,
        restartDismissed: true,
      })
    ).toBeNull();
  });
});
