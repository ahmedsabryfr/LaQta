// Download names: the default for an image, and what the user types in the Export panel.
import type { ImageFormat } from '@/types/common';
import type { ImagePayload } from '@/types/annotation';

/** Longest base name kept; leaves room for the extension and Chrome's " (1)" suffix. */
export const MAX_FILE_BASE_NAME_LENGTH = 120;

export const extensionForFormat = (format: ImageFormat): string =>
  format === 'jpeg' ? 'jpg' : format === 'webp' ? 'webp' : 'png';

export const extensionForMime = (mime: string): string =>
  mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';

const IMAGE_EXTENSION = /\.(png|jpe?g|webp)$/i;
// Characters Windows, macOS or Chrome refuse in a file name, and control characters.
// eslint-disable-next-line no-control-regex -- control characters are exactly what this strips
const ILLEGAL_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;

/**
 * Cleans a typed name into a safe base name: drops a typed image extension (the format decides
 * it), characters file systems refuse, and leading or trailing dots and spaces. Letters in any
 * script are kept. Returns '' when nothing usable is left.
 */
export const sanitizeFileBaseName = (value: string): string => {
  const cleaned = value
    .replace(ILLEGAL_CHARACTERS, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(IMAGE_EXTENSION, '')
    .replace(/^[.\s-]+|[.\s]+$/g, '')
    .replace(/-{2,}/g, '-');
  return Array.from(cleaned).slice(0, MAX_FILE_BASE_NAME_LENGTH).join('').trim();
};

/** Title or domain as an ASCII slug, as downloads were named before names were editable. */
const toSlug = (value?: string): string | undefined => {
  const normalized = value
    ?.trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return normalized || undefined;
};

/**
 * The name an export starts with: the capture's file name, else the page title or domain, plus
 * "-edited" so it sits next to the original download without replacing it in the user's mind.
 */
export const defaultFileBaseName = (
  payload: Pick<ImagePayload, 'filename' | 'pageTitle' | 'domain'> | null | undefined,
  now: number = Date.now()
): string => {
  const fromFile = payload?.filename ? sanitizeFileBaseName(payload.filename) : '';
  const base =
    fromFile || toSlug(payload?.pageTitle) || toSlug(payload?.domain) || `page-capture-${now}`;
  return `${base}-edited`;
};

/** The full download name: the typed name when usable, otherwise the default. */
export const buildDownloadName = (
  typed: string | undefined,
  fallbackBaseName: string,
  extension: string
): string => {
  const base = sanitizeFileBaseName(typed ?? '') || fallbackBaseName;
  return `${base}.${extension}`;
};
