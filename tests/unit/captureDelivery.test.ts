import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock, type ChromeMock } from '../helpers/chromeMock';

const d = vi.hoisted(() => ({
  frame: vi.fn(),
  watermark: vi.fn(),
  getFrameSettings: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('@/background/capture/framing', () => {
  class OutputTooLargeError extends Error {}
  return {
    composeFramedImageInBackground: d.frame,
    composeRawWatermarkedImageInBackground: d.watermark,
    OutputTooLargeError,
  };
});
vi.mock('@/background/settingsAccess', () => ({ getFrameExportSettings: d.getFrameSettings }));
vi.mock('@/background/notifications', () => ({ showToastOnPage: d.showToast }));

import { downloadImage, openEditor } from '@/background/capture/delivery';
import { OutputTooLargeError } from '@/background/capture/framing';
import {
  base64ToBlob,
  blobToBase64,
  getExtFromMime,
  imageInputToBase64,
  imageInputToBlob,
  withMimeExtension,
} from '@/background/capture/imageData';
import { getCapturePageMetadata } from '@/background/capture/pageMetadata';

interface Extra {
  downloads: { download: ReturnType<typeof vi.fn> };
  storage: {
    session: { set: ReturnType<typeof vi.fn> };
    local: { set: ReturnType<typeof vi.fn> };
  };
}
let chromeMock: ChromeMock & Extra;

const plain = { frameEnabled: false, watermarkEnabled: false };
const PNG_B64 = btoa('png-bytes');

beforeEach(() => {
  chromeMock = installChromeMock() as ChromeMock & Extra;
  chromeMock.downloads = { download: vi.fn(async () => 1) };
  chromeMock.storage = {
    session: { set: vi.fn(async () => undefined) },
    local: { set: vi.fn(async () => undefined) },
  };
  (chromeMock.runtime as unknown as Record<string, unknown>).openOptionsPage = vi.fn(
    async () => undefined
  );
  Object.values(d).forEach((fn) => fn.mockReset());
  d.getFrameSettings.mockResolvedValue(plain);
  d.showToast.mockResolvedValue(undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const clipboardResult = (result: unknown) =>
  chromeMock.scripting.executeScript.mockResolvedValue([{ result }]);

describe('downloadImage: download', () => {
  it('downloads a data URL with uniquify and no save-as prompt', async () => {
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {
      tabId: 1,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
    });
    expect(chromeMock.downloads.download).toHaveBeenCalledWith({
      url: `data:image/png;base64,${PNG_B64}`,
      filename: 'shot.png',
      saveAs: false,
      conflictAction: 'uniquify',
    });
  });

  it('encodes a Blob input to base64', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await downloadImage(blob, 'x.png', 'image/png', {});
    expect(chromeMock.downloads.download.mock.calls[0][0].url).toBe(
      `data:image/png;base64,${btoa(String.fromCharCode(1, 2, 3))}`
    );
  });

  it('applies the frame, and rewrites the extension to the framed output mime', async () => {
    d.getFrameSettings.mockResolvedValue({ frameEnabled: true, watermarkEnabled: true });
    d.frame.mockResolvedValue({ blob: new Blob([new Uint8Array([9])]), mime: 'image/webp' });
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {
      tabId: 1,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
      width: 800,
      height: 600,
      captureScale: 2,
    });
    expect(d.frame.mock.calls[0][5]).toEqual({
      sourceCssWidth: 800,
      sourceCssHeight: 600,
      captureScale: 2,
    });
    expect(d.watermark).not.toHaveBeenCalled();
    const call = chromeMock.downloads.download.mock.calls[0][0];
    expect(call.filename).toBe('shot.webp');
    expect(call.url.startsWith('data:image/webp;base64,')).toBe(true);
  });

  it('uses the raw watermark path when only the watermark is enabled', async () => {
    d.getFrameSettings.mockResolvedValue({ frameEnabled: false, watermarkEnabled: true });
    d.watermark.mockResolvedValue({ blob: new Blob([new Uint8Array([9])]), mime: 'image/png' });
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {});
    expect(d.frame).not.toHaveBeenCalled();
    expect(d.watermark).toHaveBeenCalledTimes(1);
  });

  it('falls back to the raw image and warns when framing fails', async () => {
    d.getFrameSettings.mockResolvedValue({ frameEnabled: true, watermarkEnabled: false });
    d.frame.mockRejectedValue(new Error('no OffscreenCanvas'));
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {
      tabId: 1,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
    });
    const call = chromeMock.downloads.download.mock.calls[0][0];
    expect(call).toMatchObject({ filename: 'shot.png', url: `data:image/png;base64,${PNG_B64}` });
    expect(d.showToast).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        variant: 'warning',
        message: expect.stringContaining('without it'),
      })
    );
  });

  it('gives a size-specific warning when the output is too large to frame', async () => {
    d.getFrameSettings.mockResolvedValue({ frameEnabled: true, watermarkEnabled: false });
    d.frame.mockRejectedValue(new OutputTooLargeError('big'));
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {
      tabId: 1,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
    });
    expect(d.showToast.mock.calls[0][1].message).toContain('too large');
  });

  it('falls back silently, without a toast, when there is no tab to report to', async () => {
    d.getFrameSettings.mockResolvedValue({ frameEnabled: true, watermarkEnabled: false });
    d.frame.mockRejectedValue(new Error('x'));
    await downloadImage(PNG_B64, 'shot.png');
    expect(d.showToast).not.toHaveBeenCalled();
    expect(chromeMock.downloads.download).toHaveBeenCalledTimes(1);
  });

  it('propagates a download failure', async () => {
    chromeMock.downloads.download.mockRejectedValue(new Error('blocked'));
    await expect(downloadImage(PNG_B64, 'shot.png')).rejects.toThrow('blocked');
  });
});

describe('downloadImage: annotate', () => {
  it('stores the payload in session storage and opens the editor, without framing', async () => {
    d.getFrameSettings.mockResolvedValue({ frameEnabled: true, watermarkEnabled: true });
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {
      outputAction: 'annotate',
      width: 10,
      height: 20,
      captureScale: 2,
      tabId: 1,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
    });
    expect(d.frame).not.toHaveBeenCalled();
    expect(chromeMock.downloads.download).not.toHaveBeenCalled();
    const stored = chromeMock.storage.session.set.mock.calls[0][0]['laqta-annotation-payload'];
    expect(stored).toMatchObject({
      base64: PNG_B64,
      filename: 'shot.png',
      mime: 'image/png',
      width: 10,
      height: 20,
      captureScale: 2,
      pageTitle: 'T',
    });
    expect(typeof stored.createdAt).toBe('number');
    expect(
      (chromeMock.runtime as unknown as { openOptionsPage: () => void }).openOptionsPage
    ).toHaveBeenCalled();
  });

  it('wraps storage failures in a retryable CAPTURE_FAILED error', async () => {
    chromeMock.storage.session.set.mockRejectedValue(new Error('QUOTA_BYTES exceeded'));
    await expect(
      downloadImage(PNG_B64, 'shot.png', 'image/png', { outputAction: 'annotate' })
    ).rejects.toMatchObject({ code: 'CAPTURE_FAILED', retryable: true });
  });

  it('openEditor falls back to local storage and a new tab when session storage / options page are unavailable', async () => {
    (chromeMock.storage as unknown as Record<string, unknown>).session = undefined;
    (chromeMock.runtime as unknown as Record<string, unknown>).openOptionsPage = undefined;
    (chromeMock.tabs as unknown as Record<string, unknown>).create = vi.fn(async () => ({}));
    await openEditor({ base64: 'a', filename: 'f.png', mime: 'image/png' });
    expect(chromeMock.storage.local.set).toHaveBeenCalledTimes(1);
    expect(chromeMock.tabs.create as unknown as ReturnType<typeof vi.fn>).toHaveBeenCalledWith({
      url: 'chrome-extension://test-extension-id/editor.html',
      active: true,
    });
  });
});

describe('downloadImage: copy', () => {
  it('refuses to copy without a tab', async () => {
    await expect(
      downloadImage(PNG_B64, 'shot.png', 'image/png', { outputAction: 'copy' })
    ).rejects.toMatchObject({
      code: 'CAPTURE_FAILED',
      technicalMessage: 'Missing tabId for copy action',
    });
  });

  it('injects the clipboard write in the isolated world with the png payload', async () => {
    clipboardResult({ ok: true });
    await downloadImage(PNG_B64, 'shot.png', 'image/png', {
      outputAction: 'copy',
      tabId: 4,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
    });
    const call = chromeMock.scripting.executeScript.mock.calls[0][0];
    expect(call.world).toBe('ISOLATED');
    expect(call.target).toEqual({ tabId: 4 });
    expect(call.args).toEqual([PNG_B64, 'image/png']);
    expect(chromeMock.downloads.download).not.toHaveBeenCalled();
  });

  it('reports the page-side clipboard error', async () => {
    clipboardResult({ ok: false, error: 'NotAllowedError: denied' });
    await expect(
      downloadImage(PNG_B64, 'shot.png', 'image/png', {
        outputAction: 'copy',
        tabId: 4,
        pageTitle: 'T',
        domain: 'd',
        url: 'u',
      })
    ).rejects.toMatchObject({
      technicalMessage: 'Clipboard write failed: NotAllowedError: denied',
    });
  });

  it('tells the user to click the page when the write is refused for focus', async () => {
    clipboardResult({ ok: false, error: 'NotAllowedError: Document is not focused.' });
    await expect(
      downloadImage(PNG_B64, 'shot.png', 'image/png', {
        outputAction: 'copy',
        tabId: 4,
        pageTitle: 'T',
        domain: 'd',
        url: 'u',
      })
    ).rejects.toMatchObject({
      userMessage: 'Copy failed: click the page and try again, or use Download.',
    });
  });

  it.each([[undefined], [null], [{}]])(
    'treats a missing clipboard result (%j) as failure',
    async (result) => {
      clipboardResult(result);
      await expect(
        downloadImage(PNG_B64, 'shot.png', 'image/png', {
          outputAction: 'copy',
          tabId: 4,
          pageTitle: 'T',
          domain: 'd',
          url: 'u',
        })
      ).rejects.toMatchObject({ code: 'CAPTURE_FAILED' });
    }
  );

  it('maps an injection failure (restricted page) to a friendly error', async () => {
    chromeMock.scripting.executeScript.mockRejectedValue(
      new Error('Cannot access a chrome:// URL')
    );
    await expect(
      downloadImage(PNG_B64, 'shot.png', 'image/png', {
        outputAction: 'copy',
        tabId: 4,
        pageTitle: 'T',
        domain: 'd',
        url: 'u',
      })
    ).rejects.toMatchObject({ userMessage: expect.stringContaining('Clipboard not available') });
  });

  it('fails clearly when a non-png image cannot be re-encoded for the clipboard', async () => {
    await expect(
      downloadImage(PNG_B64, 'shot.jpg', 'image/jpeg', {
        outputAction: 'copy',
        tabId: 4,
        pageTitle: 'T',
        domain: 'd',
        url: 'u',
      })
    ).rejects.toMatchObject({
      userMessage: expect.stringContaining('could not prepare the image'),
    });
    expect(chromeMock.scripting.executeScript).not.toHaveBeenCalled();
  });
});

describe('downloadImage: metadata resolution', () => {
  it('looks up tab metadata only when some of it is missing', async () => {
    await downloadImage(PNG_B64, 'a.png', 'image/png', {
      tabId: 3,
      pageTitle: 'T',
      domain: 'd',
      url: 'u',
    });
    expect(chromeMock.tabs.get).not.toHaveBeenCalled();
    chromeMock.tabs.get.mockResolvedValue({ title: 'Hello', url: 'https://www.example.com/x' });
    await downloadImage(PNG_B64, 'a.png', 'image/png', { tabId: 3 });
    expect(chromeMock.tabs.get).toHaveBeenCalledWith(3);
  });
});

describe('imageData helpers', () => {
  it('round-trips bytes through base64 for payloads larger than the chunk size', async () => {
    const bytes = new Uint8Array(0x8000 * 2 + 5).map((_, i) => i % 251);
    const base64 = await blobToBase64(new Blob([bytes]));
    const back = new Uint8Array(await base64ToBlob(base64, 'image/png').arrayBuffer());
    expect(back).toEqual(bytes);
  });

  it('imageInputToBlob fills in a missing blob type but keeps an existing one', () => {
    expect(imageInputToBlob(new Blob(['x']), 'image/png').type).toBe('image/png');
    expect(imageInputToBlob(new Blob(['x'], { type: 'image/webp' }), 'image/png').type).toBe(
      'image/webp'
    );
    expect(imageInputToBlob('eA==', 'image/jpeg').type).toBe('image/jpeg');
  });

  it('imageInputToBase64 passes strings through untouched', async () => {
    await expect(imageInputToBase64('abc', 'image/png')).resolves.toBe('abc');
  });

  it('maps mimes to extensions, defaulting to png', () => {
    expect(getExtFromMime('image/jpeg')).toBe('jpg');
    expect(getExtFromMime('image/webp')).toBe('webp');
    expect(getExtFromMime('image/png')).toBe('png');
    expect(getExtFromMime('application/octet-stream')).toBe('png');
  });

  it('replaces only the final extension, and appends one when missing', () => {
    expect(withMimeExtension('a.b.png', 'image/webp')).toBe('a.b.webp');
    expect(withMimeExtension('noext', 'image/jpeg')).toBe('noext.jpg');
    expect(withMimeExtension('dir.v2/name', 'image/png')).toBe('dir.v2/name.png');
  });
});

describe('getCapturePageMetadata', () => {
  it('returns placeholders without a tab id', async () => {
    await expect(getCapturePageMetadata()).resolves.toEqual({
      filenameTitle: 'page',
      filenameHost: 'page',
    });
  });

  it('extracts title, host (without www) and URL for http pages, collapsing whitespace', async () => {
    chromeMock.tabs.get.mockResolvedValue({
      title: '  My   Page \n',
      url: 'https://www.example.com/a?b',
    });
    await expect(getCapturePageMetadata(1)).resolves.toEqual({
      pageTitle: 'My Page',
      domain: 'example.com',
      url: 'https://www.example.com/a?b',
      filenameTitle: 'My Page',
      filenameHost: 'example.com',
    });
  });

  it('falls back to the domain when the title is blank', async () => {
    chromeMock.tabs.get.mockResolvedValue({ title: '   ', url: 'http://example.org' });
    const meta = await getCapturePageMetadata(1);
    expect(meta.filenameTitle).toBe('example.org');
    expect(meta.pageTitle).toBeUndefined();
  });

  it('never leaks non-http URLs (file:, chrome:, data:) into metadata', async () => {
    for (const url of ['file:///secret/path.html', 'chrome://settings', 'data:text/html,hi']) {
      chromeMock.tabs.get.mockResolvedValue({ title: 'T', url });
      const meta = await getCapturePageMetadata(1);
      expect(meta.url).toBeUndefined();
      expect(meta.domain).toBeUndefined();
      expect(meta.filenameHost).toBe('T');
    }
  });

  it('handles a tab without a URL (no host permission)', async () => {
    chromeMock.tabs.get.mockResolvedValue({ title: 'T' });
    expect((await getCapturePageMetadata(1)).filenameHost).toBe('T');
  });

  it('degrades to placeholders when the tab lookup fails', async () => {
    chromeMock.tabs.get.mockRejectedValue(new Error('No tab with id'));
    await expect(getCapturePageMetadata(1)).resolves.toEqual({
      filenameTitle: 'page',
      filenameHost: 'page',
    });
  });
});
