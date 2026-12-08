import type { ImageFormat } from '@/types/common';
import type { FilenameConfig, FilenameResult, FormatMeta } from '@/types/background';

/**
 * Sanitize a string for use in filenames
 */
export function sanitizeFilenamePart(part: string): string {
  return String(part)
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '');
}

/**
 * Normalize image format to standard values
 */
export function normalizeFormat(fmt: string | undefined): 'png' | 'jpeg' | 'webp' {
  const f = String(fmt || 'jpeg').toLowerCase();
  if (f === 'jpeg' || f === 'jpg') return 'jpeg';
  if (f === 'webp') return 'webp';
  return 'png';
}

/**
 * Get format metadata (MIME type, file extension)
 */
export function getFormatMeta(fmt: ImageFormat | string | undefined): FormatMeta {
  const f = normalizeFormat(fmt);
  if (f === 'jpeg') return { fmt: 'jpeg', mime: 'image/jpeg', ext: 'jpg' };
  if (f === 'webp') return { fmt: 'webp', mime: 'image/webp', ext: 'webp' };
  return { fmt: 'png', mime: 'image/png', ext: 'png' };
}

/**
 * Centralized filename builder for all capture types
 */
export function buildFilename(config: FilenameConfig): FilenameResult {
  const {
    kind,
    title,
    prefix = '',
    imageFormat,
    scale,
    breakpoint,
    segment,
    totalSegments,
    host,
    width,
    height,
  } = config;

  const { mime, ext } = getFormatMeta(imageFormat);
  const normalizedTitle = (title || 'page').trim().replace(/\s+/g, ' ');
  const truncatedTitle = normalizedTitle.split(/\s+/).slice(0, 6).join(' ').slice(0, 80);
  const safeTitle = sanitizeFilenamePart(truncatedTitle || 'page') || 'page';
  const safePrefixValue = prefix ? sanitizeFilenamePart(prefix) : '';
  const safePrefix = safePrefixValue ? `${safePrefixValue}_` : '';
  const safeHost = host ? sanitizeFilenamePart(host) || safeTitle : safeTitle;
  const safeRegionBase = title ? safeTitle : safeHost;

  // Create readable timestamp: 20251128_143045 (YYYYMMDD_HHMMSS)
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const timestamp = `${datePart}_${timePart}`;

  // Template builders for each capture type
  const templates: Record<string, () => string> = {
    breakpoint: () => {
      const bp = breakpoint || { width, height };
      const dim = bp && bp.width && bp.height ? `_${bp.width}x${bp.height}` : '';
      return `${safePrefix}${safeTitle}_${timestamp}${dim}.${ext}`;
    },
    viewport: () => `${safePrefix}${safeTitle}_${timestamp}.${ext}`,
    'fullpage-standard': () => {
      const scaleSuffix = scale && scale > 1 ? `_${scale}x` : '';
      const bp = breakpoint || { width, height };
      const dim = bp && bp.width && bp.height ? `_${bp.width}x${bp.height}` : '';
      return `${safePrefix}${safeTitle}_${timestamp}${scaleSuffix}${dim}.${ext}`;
    },
    'whatever-sequence': () => {
      const segmentSuffix =
        segment && totalSegments
          ? `_part${String(segment).padStart(2, '0')}-of-${String(totalSegments).padStart(2, '0')}`
          : '';
      return `${safePrefix}${safeTitle}_${timestamp}${segmentSuffix}.${ext}`;
    },
    'whatever-combined': () => {
      return `${safePrefix}${safeTitle}_${timestamp}.${ext}`;
    },
    element: () => `${safePrefix}${safeTitle}_${timestamp}.${ext}`,
    region: () => {
      const dim = width && height ? `_${width}x${height}` : '';
      return `${safePrefix}${safeRegionBase}_${timestamp}${dim}.${ext}`;
    },
    section: () => {
      const bp = breakpoint || { width, height };
      const dim = bp && bp.width && bp.height ? `_${bp.width}x${bp.height}` : '';
      return `${safePrefix}${safeTitle}_section_${timestamp}${dim}.${ext}`;
    },
  };

  // Generate filename or fallback to timestamp only
  const filename = templates[kind]?.() ?? `${safePrefix}${safeTitle}_${timestamp}.${ext}`;

  return { filename, mime };
}
