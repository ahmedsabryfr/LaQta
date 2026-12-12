// Blob <-> base64 conversions and mime/extension helpers for captured images.

export const base64ToBlob = (base64: string, mime: string): Blob => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
};

/**
 * Converts image Blob to Base64 string for data transport.
 * Necessary for chrome.downloads and passing data between background and UI tabs.
 */
export const blobToBase64 = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

export const imageInputToBlob = (input: Blob | string, mime: string): Blob => {
  if (input instanceof Blob) {
    if (!input.type && mime) {
      return input.slice(0, input.size, mime);
    }
    return input;
  }
  return base64ToBlob(input, mime);
};

export const imageInputToBase64 = async (input: Blob | string, mime: string): Promise<string> => {
  if (typeof input === 'string') {
    return input;
  }
  const normalizedBlob = imageInputToBlob(input, mime);
  return blobToBase64(normalizedBlob);
};

/**
 * Synchronizes filename extensions with actual output formats.
 * Prevents misleading filenames (e.g. .png for a WebP) after the framing process.
 */
export const getExtFromMime = (mime: string): string => {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  return 'png';
};

export const withMimeExtension = (filename: string, mime: string): string => {
  const ext = getExtFromMime(mime);
  if (/\.[^./\\]+$/.test(filename)) {
    return filename.replace(/\.[^./\\]+$/, `.${ext}`);
  }
  return `${filename}.${ext}`;
};
