import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';
import {
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_CHECK_STORAGE_KEY,
  dismissUpdate,
  getAvailableUpdate,
  normalizeUpdateCheckState,
  parseRelease,
  runUpdateCheck,
  type UpdateCheckState,
} from '@/ui/lib/updateCheck';
import { GITHUB_LATEST_RELEASE_API_URL } from '@/shared/links';

const NOW = 1_800_000_000_000;
const DIGEST = 'sha256:' + 'ab'.repeat(32);
const RELEASE = {
  tag_name: 'v1.2.0',
  html_url: 'https://github.com/ahmedsabryfr/LaQta/releases/tag/v1.2.0',
  draft: false,
  prerelease: false,
  assets: [
    {
      name: 'laqta-extension-v1.2.0.zip',
      browser_download_url:
        'https://github.com/ahmedsabryfr/LaQta/releases/download/v1.2.0/laqta-extension-v1.2.0.zip',
      digest: DIGEST,
    },
  ],
};
const ZIP_URL = RELEASE.assets[0].browser_download_url;

const jsonResponse = (body: unknown, status = 200): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

let chromeMock: ChromeMock;
let fetchMock: ReturnType<typeof vi.fn>;

const seed = (state: Partial<UpdateCheckState>) => {
  chromeMock.storage.data[UPDATE_CHECK_STORAGE_KEY] = state;
};
const stored = () => chromeMock.storage.data[UPDATE_CHECK_STORAGE_KEY] as UpdateCheckState;

beforeEach(() => {
  chromeMock = installChromeMock();
  chromeMock.runtime.getManifest.mockReturnValue({ version: '1.0.0' });
  chromeMock.management.getSelf.mockResolvedValue({ installType: 'development' });
  fetchMock = vi.fn(async () => jsonResponse(RELEASE));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('parseRelease', () => {
  it('strips the leading v and returns the html_url and the zip asset', () => {
    expect(parseRelease(RELEASE)).toEqual({
      version: '1.2.0',
      url: RELEASE.html_url,
      downloadUrl: ZIP_URL,
      digest: DIGEST,
    });
  });

  it('picks the extension zip out of several assets', () => {
    const assets = [
      { name: 'checksums.txt', browser_download_url: 'https://github.com/x/checksums.txt' },
      { name: 'laqta-extension-v1.2.0.zip.sig', browser_download_url: 'https://github.com/x/sig' },
      ...RELEASE.assets,
    ];
    expect(parseRelease({ ...RELEASE, assets })?.downloadUrl).toBe(ZIP_URL);
  });

  it('leaves downloadUrl null when there is no matching, trusted asset', () => {
    expect(parseRelease({ ...RELEASE, assets: undefined })?.downloadUrl).toBeNull();
    expect(parseRelease({ ...RELEASE, assets: 'nope' })?.downloadUrl).toBeNull();
    expect(parseRelease({ ...RELEASE, assets: [null, 7, {}] })?.downloadUrl).toBeNull();
    expect(
      parseRelease({
        ...RELEASE,
        assets: [{ name: 'source.zip', browser_download_url: 'https://github.com/x/source.zip' }],
      })?.downloadUrl
    ).toBeNull();
    expect(
      parseRelease({
        ...RELEASE,
        assets: [
          {
            name: 'laqta-extension-v1.2.0.zip',
            browser_download_url: 'https://evil.example/laqta-extension-v1.2.0.zip',
          },
        ],
      })?.downloadUrl
    ).toBeNull();
  });

  it('reads the asset digest and lowercases it', () => {
    const upper = 'sha256:' + 'AB'.repeat(32);
    const assets = [{ ...RELEASE.assets[0], digest: upper }];
    expect(parseRelease({ ...RELEASE, assets })?.digest).toBe(DIGEST);
  });

  it('leaves digest null when it is absent or not a sha256', () => {
    const withDigest = (digest: unknown) => [{ ...RELEASE.assets[0], digest }];
    const noDigest = [{ name: RELEASE.assets[0].name, browser_download_url: ZIP_URL }];
    expect(parseRelease({ ...RELEASE, assets: noDigest })?.digest).toBeNull();
    expect(parseRelease({ ...RELEASE, assets: withDigest(null) })?.digest).toBeNull();
    expect(parseRelease({ ...RELEASE, assets: withDigest(42) })?.digest).toBeNull();
    expect(parseRelease({ ...RELEASE, assets: withDigest('sha1:abc') })?.digest).toBeNull();
    expect(parseRelease({ ...RELEASE, assets: withDigest('sha256:abc') })?.digest).toBeNull();
    expect(
      parseRelease({ ...RELEASE, assets: withDigest('sha256:' + 'zz'.repeat(32)) })?.digest
    ).toBeNull();
  });

  it('does not take a digest from an asset it does not trust', () => {
    const other = {
      name: 'source.zip',
      browser_download_url: 'https://github.com/x',
      digest: DIGEST,
    };
    expect(parseRelease({ ...RELEASE, assets: [other] })).toMatchObject({
      downloadUrl: null,
      digest: null,
    });
  });

  it('ignores drafts, prereleases and malformed payloads', () => {
    expect(parseRelease({ ...RELEASE, draft: true })).toBeNull();
    expect(parseRelease({ ...RELEASE, prerelease: true })).toBeNull();
    expect(parseRelease({ ...RELEASE, tag_name: 'nightly' })).toBeNull();
    expect(parseRelease({ ...RELEASE, tag_name: 'v1.2.0-rc.1' })).toBeNull();
    expect(parseRelease({ ...RELEASE, html_url: 'https://evil.example/x' })).toBeNull();
    expect(parseRelease({ tag_name: 'v1.2.0' })).toBeNull();
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease('nope')).toBeNull();
  });
});

describe('getAvailableUpdate', () => {
  const state = (over: Partial<UpdateCheckState>): UpdateCheckState => ({
    ...normalizeUpdateCheckState(null),
    latestVersion: '1.2.0',
    latestUrl: RELEASE.html_url,
    latestDownloadUrl: ZIP_URL,
    latestDigest: DIGEST,
    ...over,
  });

  it('returns a newer, undismissed version', () => {
    expect(getAvailableUpdate(state({}), '1.0.0')).toEqual({
      version: '1.2.0',
      url: RELEASE.html_url,
      downloadUrl: ZIP_URL,
      digest: DIGEST,
    });
  });

  it('works with an old cache that has no download url', () => {
    const old = normalizeUpdateCheckState({ latestVersion: '1.2.0', latestUrl: RELEASE.html_url });
    expect(old.latestDownloadUrl).toBeNull();
    expect(old.latestDigest).toBeNull();
    expect(getAvailableUpdate(old, '1.0.0')).toEqual({
      version: '1.2.0',
      url: RELEASE.html_url,
      downloadUrl: null,
      digest: null,
    });
  });

  it('returns null for the same, an older, or a dismissed version', () => {
    expect(getAvailableUpdate(state({}), '1.2.0')).toBeNull();
    expect(getAvailableUpdate(state({}), '2.0.0')).toBeNull();
    expect(getAvailableUpdate(state({ dismissedVersion: '1.2.0' }), '1.0.0')).toBeNull();
  });

  it('shows a version newer than the dismissed one', () => {
    expect(getAvailableUpdate(state({ dismissedVersion: '1.1.0' }), '1.0.0')?.version).toBe(
      '1.2.0'
    );
  });
});

describe('runUpdateCheck', () => {
  it('fetches the latest release with the GitHub accept header and a timeout signal', async () => {
    const update = await runUpdateCheck({ enabled: true, now: NOW });

    expect(update).toEqual({
      version: '1.2.0',
      url: RELEASE.html_url,
      downloadUrl: ZIP_URL,
      digest: DIGEST,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(GITHUB_LATEST_RELEASE_API_URL);
    expect(init.headers).toEqual({ Accept: 'application/vnd.github+json' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(stored()).toMatchObject({
      lastCheckedAt: NOW,
      latestVersion: '1.2.0',
      latestUrl: RELEASE.html_url,
      latestDownloadUrl: ZIP_URL,
      latestDigest: DIGEST,
    });
  });

  it('makes no request on a store install', async () => {
    chromeMock.management.getSelf.mockResolvedValue({ installType: 'normal' });
    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(chromeMock.storage.local.set).not.toHaveBeenCalled();
  });

  it.each(['normal', 'admin', 'sideload', 'other'])(
    'makes no request for installType %s',
    async (t) => {
      chromeMock.management.getSelf.mockResolvedValue({ installType: t });
      await runUpdateCheck({ enabled: true, now: NOW });
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it('makes no request when getSelf fails', async () => {
    chromeMock.management.getSelf.mockRejectedValue(new Error('unavailable'));
    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('makes no request, and does not even look up the install, when the toggle is off', async () => {
    await expect(runUpdateCheck({ enabled: false, now: NOW })).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(chromeMock.management.getSelf).not.toHaveBeenCalled();
  });

  it('throttles to once per 24h and reuses the cached result', async () => {
    seed({
      lastCheckedAt: NOW - UPDATE_CHECK_INTERVAL_MS + 1000,
      latestVersion: '1.3.0',
      latestUrl: RELEASE.html_url,
    });

    const update = await runUpdateCheck({ enabled: true, now: NOW });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(update?.version).toBe('1.3.0');
  });

  it('checks again once 24h have passed', async () => {
    seed({ lastCheckedAt: NOW - UPDATE_CHECK_INTERVAL_MS });
    await runUpdateCheck({ enabled: true, now: NOW });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not let a clock that moved backwards block checks', async () => {
    seed({ lastCheckedAt: NOW + 10 * UPDATE_CHECK_INTERVAL_MS });
    await runUpdateCheck({ enabled: true, now: NOW });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('hides a dismissed version but shows a later one', async () => {
    seed({ dismissedVersion: '1.2.0' });
    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse({ ...RELEASE, tag_name: 'v1.3.0' }));
    const update = await runUpdateCheck({ enabled: true, now: NOW + UPDATE_CHECK_INTERVAL_MS });
    expect(update?.version).toBe('1.3.0');
    expect(stored().dismissedVersion).toBe('1.2.0');
  });

  it('returns null when the latest release is not newer', async () => {
    chromeMock.runtime.getManifest.mockReturnValue({ version: '1.2.0' });
    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();
  });

  it('fails silently on a 404 and still records the attempt', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'Not Found' }, 404));

    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();

    expect(stored().lastCheckedAt).toBe(NOW);
    expect(stored().latestVersion).toBeNull();
    expect(console.error).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('fails silently on a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();

    expect(stored().lastCheckedAt).toBe(NOW);
    expect(console.error).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('fails silently on invalid JSON and keeps a previously cached version', async () => {
    seed({
      lastCheckedAt: NOW - UPDATE_CHECK_INTERVAL_MS,
      latestVersion: '1.1.0',
      latestUrl: RELEASE.html_url,
    });
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('bad json');
      },
    } as unknown as Response);

    const update = await runUpdateCheck({ enabled: true, now: NOW });

    expect(update?.version).toBe('1.1.0');
    expect(console.error).not.toHaveBeenCalled();
  });

  it('ignores a prerelease payload', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ...RELEASE, prerelease: true }));
    await expect(runUpdateCheck({ enabled: true, now: NOW })).resolves.toBeNull();
  });

  it('aborts a request that exceeds the timeout', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError'))
            );
          })
      );

      const pending = runUpdateCheck({ enabled: true, now: NOW, timeoutMs: 5000 });
      await vi.advanceTimersByTimeAsync(5001);

      await expect(pending).resolves.toBeNull();
      expect(stored().lastCheckedAt).toBe(NOW);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('dismissUpdate', () => {
  it('stores the dismissed version without touching the rest of the state', async () => {
    seed({ lastCheckedAt: NOW, latestVersion: '1.2.0', latestUrl: RELEASE.html_url });
    await dismissUpdate('1.2.0');
    expect(stored()).toEqual({
      lastCheckedAt: NOW,
      latestVersion: '1.2.0',
      latestUrl: RELEASE.html_url,
      latestDownloadUrl: null,
      latestDigest: null,
      dismissedVersion: '1.2.0',
    });
  });
});
