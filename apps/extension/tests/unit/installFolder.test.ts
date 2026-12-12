import { describe, expect, it, vi } from 'vitest';
import { checkInstallFolder, FOLDER_CHECK_FILE } from '@/pages/update/lib/installFolder';
import {
  downloadRelease,
  isReleaseDownloadUrl,
  MAX_DOWNLOAD_BYTES,
} from '@/pages/update/lib/download';
import { createMemoryFs } from '../helpers/memoryDir';

const asHandle = (fs: ReturnType<typeof createMemoryFs>) =>
  fs.root as unknown as FileSystemDirectoryHandle;

describe('checkInstallFolder', () => {
  it('passes when the extension serves the token, then deletes the check file', async () => {
    const fs = createMemoryFs({ 'manifest.json': '{}' });
    const fetchFile = vi.fn(async () => new Response(fs.text(FOLDER_CHECK_FILE)));
    const result = await checkInstallFolder(asHandle(fs), {
      getUrl: (path) => `chrome-extension://abc/${path}`,
      fetchFile,
      randomToken: () => 'token-123',
    });
    expect(result).toEqual({ ok: true });
    expect(fetchFile).toHaveBeenCalledWith(`chrome-extension://abc/${FOLDER_CHECK_FILE}`, {
      cache: 'no-store',
    });
    expect(fs.files.has(FOLDER_CHECK_FILE)).toBe(false);
  });

  it('reports a mismatch when Chrome serves another file or none, and still cleans up', async () => {
    for (const fetchFile of [
      async () => new Response('some other token'),
      async () => new Response('', { status: 404 }),
      async () => {
        throw new TypeError('Failed to fetch');
      },
    ]) {
      const fs = createMemoryFs({ 'manifest.json': '{}' });
      const result = await checkInstallFolder(asHandle(fs), {
        getUrl: (path) => path,
        fetchFile,
        randomToken: () => 'token-123',
      });
      expect(result).toMatchObject({ ok: false, reason: 'mismatch' });
      expect(fs.files.has(FOLDER_CHECK_FILE)).toBe(false);
    }
  });

  it('reports an error when the folder cannot be written', async () => {
    const fs = createMemoryFs();
    fs.failWriteWhen = () => true;
    const result = await checkInstallFolder(asHandle(fs), {
      getUrl: (path) => path,
      fetchFile: async () => new Response(''),
      randomToken: () => 't',
    });
    expect(result).toMatchObject({ ok: false, reason: 'error' });
  });
});

const RELEASE_URL =
  'https://github.com/ahmedsabryfr/LaQta/releases/download/v2.2.0/laqta-extension-v2.2.0.zip';

describe('downloadRelease', () => {
  it('only accepts the project release download links', () => {
    expect(isReleaseDownloadUrl(RELEASE_URL)).toBe(true);
    expect(isReleaseDownloadUrl('https://evil.test/laqta-extension-v2.2.0.zip')).toBe(false);
    expect(
      isReleaseDownloadUrl(
        'https://github.com/someoneelse/LaQta/releases/download/v2.2.0/laqta-extension-v2.2.0.zip'
      )
    ).toBe(false);
    expect(isReleaseDownloadUrl(`${RELEASE_URL}.exe`)).toBe(false);
  });

  it('streams the body, reports progress and follows redirects', async () => {
    const fetchFn = vi.fn(
      async () => new Response(new Uint8Array([1, 2, 3, 4]), { headers: { 'content-length': '4' } })
    ) as unknown as typeof fetch;
    const progress = vi.fn();
    const bytes = await downloadRelease(RELEASE_URL, progress, undefined, fetchFn);
    expect(Array.from(bytes)).toEqual([1, 2, 3, 4]);
    expect(progress).toHaveBeenLastCalledWith({ received: 4, total: 4 });
    expect(fetchFn).toHaveBeenCalledWith(
      RELEASE_URL,
      expect.objectContaining({ redirect: 'follow', credentials: 'omit' })
    );
  });

  it('refuses a wrong link, an error status and an oversized download', async () => {
    const ok = (async () => new Response('x')) as unknown as typeof fetch;
    await expect(
      downloadRelease('https://evil.test/a.zip', vi.fn(), undefined, ok)
    ).rejects.toThrow(/not a LaQta release/);
    const bad = (async () => new Response('no', { status: 404 })) as unknown as typeof fetch;
    await expect(downloadRelease(RELEASE_URL, vi.fn(), undefined, bad)).rejects.toThrow(/404/);
    const huge = (async () =>
      new Response('x', {
        headers: { 'content-length': String(MAX_DOWNLOAD_BYTES + 1) },
      })) as unknown as typeof fetch;
    await expect(downloadRelease(RELEASE_URL, vi.fn(), undefined, huge)).rejects.toThrow(
      /too large/
    );
  });
});
