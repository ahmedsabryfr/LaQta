// Image types for downloads and the clipboard. Chrome's clipboard only takes PNG images, so a
// copy is always PNG whatever format the download uses.
import type { ImageFormat } from '@/types/common';

export const imageFormatToMime = (format: ImageFormat): string =>
  format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';

/** The MIME type every copy writes. */
export const COPY_MIME = 'image/png';
