// Downloads the release zip. The GitHub build asks for `github.com` and GitHub's two release
// asset hosts in `host_permissions` (see scripts/apply-github-channel.mjs), because the download
// redirects to a host that sends no CORS headers.

import { GITHUB_REPO_URL } from '@/shared/links';

/** Larger than any real release (about 3 MB); stops a wrong or hostile response early. */
export const MAX_DOWNLOAD_BYTES = 30 * 1024 * 1024;

const RELEASE_DOWNLOAD_PREFIX = `${GITHUB_REPO_URL}/releases/download/`;

/** Only the project's own release downloads are fetched. */
export const isReleaseDownloadUrl = (url: string): boolean =>
  url.startsWith(RELEASE_DOWNLOAD_PREFIX) && /\/laqta-extension-v\d+\.\d+\.\d+\.zip$/.test(url);

export interface DownloadProgress {
  received: number;
  /** Null when the server did not say how large the file is. */
  total: number | null;
}

export const downloadRelease = async (
  url: string,
  onProgress: (progress: DownloadProgress) => void,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch
): Promise<Uint8Array> => {
  if (!isReleaseDownloadUrl(url)) throw new Error('This is not a LaQta release download link.');

  const response = await fetchFn(url, { credentials: 'omit', redirect: 'follow', signal });
  if (!response.ok) throw new Error(`GitHub answered with status ${response.status}.`);

  const length = Number(response.headers.get('content-length'));
  const total = Number.isFinite(length) && length > 0 ? length : null;
  if (total !== null && total > MAX_DOWNLOAD_BYTES) throw new Error('The download is too large.');
  if (!response.body) throw new Error('The download had no content.');

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
    if (received > MAX_DOWNLOAD_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error('The download is too large.');
    }
    chunks.push(value);
    onProgress({ received, total });
  }

  const bytes = new Uint8Array(received);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
};
