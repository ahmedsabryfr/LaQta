// Delivers a finished capture: download, clipboard copy, or hand-off to the editor.

import { ExtensionError } from '@/errors/laqtaErrors';
import type { DownloadImageOptions } from '@/types/background';
import { showToastOnPage } from '../notifications';
import { getFrameExportSettings } from '../settingsAccess';
import {
  composeFramedImageInBackground,
  composeRawWatermarkedImageInBackground,
  OutputTooLargeError,
} from './framing';
import { blobToBase64, imageInputToBase64, imageInputToBlob, withMimeExtension } from './imageData';
import { getCapturePageMetadata } from './pageMetadata';
import { readConfiguredImageQuality } from '@/shared/settings/imageQuality';

interface EditorPayload {
  base64: string;
  filename: string;
  mime: string;
  width?: number;
  height?: number;
  captureScale?: number;
  pageTitle?: string;
  domain?: string;
  url?: string;
}

const EDITOR_PAYLOAD_STORAGE_KEY = 'laqta-annotation-payload';

export const openEditor = async (payload: EditorPayload): Promise<void> => {
  const fullPayload = {
    ...payload,
    createdAt: Date.now(),
  };

  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ [EDITOR_PAYLOAD_STORAGE_KEY]: fullPayload });
    } else {
      await chrome.storage.local.set({ [EDITOR_PAYLOAD_STORAGE_KEY]: fullPayload });
    }
  } catch (error) {
    console.error('Failed to store annotation payload:', error);
    throw error;
  }

  if (chrome.runtime?.openOptionsPage) {
    await chrome.runtime.openOptionsPage();
  } else {
    await chrome.tabs.create({
      url: chrome.runtime.getURL('editor.html'),
      active: true,
    });
  }
};

/**
 * Chrome's async clipboard reliably accepts image/png only, so re-encode other
 * formats here (the service worker has OffscreenCanvas) before handing data to the page.
 */
const toPngForClipboard = async (
  input: Blob | string,
  mimeType: string
): Promise<{ base64: string; mime: string }> => {
  if (mimeType === 'image/png') {
    return { base64: await imageInputToBase64(input, mimeType), mime: 'image/png' };
  }

  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    throw new Error('PNG re-encoding is not supported in this environment');
  }

  const bitmap = await createImageBitmap(imageInputToBlob(input, mimeType));
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get OffscreenCanvas context');
    }
    ctx.drawImage(bitmap, 0, 0);
    const pngBlob = await canvas.convertToBlob({ type: 'image/png' });
    return { base64: await blobToBase64(pngBlob), mime: 'image/png' };
  } finally {
    bitmap.close();
  }
};

const copyImageToClipboard = async (
  tabId: number,
  input: Blob | string,
  mimeType: string
): Promise<void> => {
  let png: { base64: string; mime: string };
  try {
    png = await toPngForClipboard(input, mimeType);
  } catch (error) {
    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage:
        'Copy failed: could not prepare the image for the clipboard. Try Download or Edit.',
      technicalMessage: `Clipboard PNG encoding failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`,
      severity: 'warning',
      retryable: true,
      source: 'background',
      cause: error,
    });
  }

  let res: Array<{ result?: unknown }>;
  try {
    res = await chrome.scripting.executeScript({
      target: { tabId },
      // Isolated world keeps page scripts from hooking navigator.clipboard and reading the image.
      world: 'ISOLATED',
      args: [png.base64, png.mime],
      func: async (b64, mime) => {
        try {
          // The page must hold focus for the async clipboard to accept a write.
          if (!document.hasFocus()) {
            await new Promise<void>((resolve) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                window.removeEventListener('focus', finish);
                clearInterval(poll);
                clearTimeout(timer);
                resolve();
              };
              const poll = setInterval(() => {
                if (document.hasFocus()) finish();
              }, 100);
              const timer = setTimeout(finish, 3000);
              window.addEventListener('focus', finish);
            });
          }
          const binary = atob(b64);
          const len = binary.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: mime });
          const data = [new ClipboardItem({ [mime]: blob })];
          try {
            await navigator.clipboard.write(data);
          } catch (writeError) {
            if (!(writeError instanceof Error) || writeError.name !== 'NotAllowedError') {
              throw writeError;
            }
            await new Promise<void>((resolve) => setTimeout(resolve, 400));
            await navigator.clipboard.write([new ClipboardItem({ [mime]: blob })]);
          }
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
          };
        }
      },
    });
  } catch (error) {
    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage: 'Copy failed: Clipboard not available on this page. Try Download or Edit.',
      technicalMessage: `Clipboard script injection failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`,
      severity: 'warning',
      retryable: true,
      source: 'background',
      cause: error,
    });
  }

  const result = res?.[0]?.result as { ok?: boolean; error?: string } | undefined;
  if (!result?.ok) {
    const focusRelated = Boolean(
      result?.error && /NotAllowedError|not focused/i.test(result.error)
    );
    throw new ExtensionError({
      code: 'CAPTURE_FAILED',
      userMessage: focusRelated
        ? 'Copy failed: click the page and try again, or use Download.'
        : 'Copy failed: Clipboard not available on this page. Try Download or Edit.',
      technicalMessage: result?.error
        ? `Clipboard write failed: ${result.error}`
        : 'Clipboard write returned no result',
      severity: 'warning',
      retryable: true,
      source: 'background',
    });
  }
};

export const downloadImage = async (
  image: Blob | string,
  filename: string,
  mime = 'image/png',
  options: DownloadImageOptions = {}
): Promise<void> => {
  const outputAction = options.outputAction || 'download';
  const needsResolvedMetadata = Boolean(
    options.tabId && (!options.pageTitle || !options.domain || !options.url)
  );
  const resolvedMetadata = needsResolvedMetadata
    ? await getCapturePageMetadata(options.tabId)
    : undefined;
  const metadata = {
    pageTitle: options.pageTitle || resolvedMetadata?.pageTitle,
    domain: options.domain || resolvedMetadata?.domain,
    url: options.url || resolvedMetadata?.url,
  };

  if (outputAction === 'annotate') {
    try {
      const base64 = await imageInputToBase64(image, mime);
      await openEditor({
        base64,
        filename,
        mime,
        width: options?.width,
        height: options?.height,
        captureScale: options?.captureScale,
        pageTitle: metadata.pageTitle,
        domain: metadata.domain,
        url: metadata.url,
      });
    } catch (error) {
      throw new ExtensionError({
        code: 'CAPTURE_FAILED',
        userMessage: 'Could not open editor. Please try again.',
        technicalMessage: error instanceof Error ? error.message : String(error),
        severity: 'error',
        retryable: true,
        source: 'background',
        cause: error,
      });
    }
    return;
  }

  const frameSettings = await getFrameExportSettings();
  const imageQuality = await readConfiguredImageQuality();
  let outputImage: Blob | string = image;
  let outputMime = mime;
  let outputFilename = filename;

  if (
    (outputAction === 'download' || outputAction === 'copy') &&
    (frameSettings.frameEnabled || frameSettings.watermarkEnabled)
  ) {
    try {
      if (frameSettings.frameEnabled) {
        const framed = await composeFramedImageInBackground(
          image,
          mime,
          frameSettings,
          mime,
          metadata,
          {
            sourceCssWidth: options.sourceCssWidth || options.width,
            sourceCssHeight: options.sourceCssHeight || options.height,
            captureScale: options.captureScale,
          },
          imageQuality
        );
        outputImage = framed.blob;
        outputMime = framed.mime;
        outputFilename = withMimeExtension(filename, outputMime);
      } else if (frameSettings.watermarkEnabled) {
        const watermarked = await composeRawWatermarkedImageInBackground(
          image,
          mime,
          mime,
          imageQuality
        );
        outputImage = watermarked.blob;
        outputMime = watermarked.mime;
        outputFilename = withMimeExtension(filename, outputMime);
      }
    } catch (error) {
      console.warn('Output composition failed in background, falling back to raw output:', error);
      if (options.tabId) {
        await showToastOnPage(options.tabId, {
          message:
            error instanceof OutputTooLargeError
              ? 'Image is too large to add the frame or watermark, so it was exported without it.'
              : 'Could not add the frame or watermark, so the image was exported without it.',
          variant: 'warning',
          duration: 4000,
        });
      }
      outputImage = image;
      outputMime = mime;
      outputFilename = filename;
    }
  }

  if (outputAction === 'copy') {
    if (!options.tabId) {
      throw new ExtensionError({
        code: 'CAPTURE_FAILED',
        userMessage: 'Copy failed: no active tab context.',
        technicalMessage: 'Missing tabId for copy action',
        severity: 'warning',
        retryable: true,
        source: 'background',
      });
    }
    await copyImageToClipboard(options.tabId, outputImage, outputMime);
    return;
  }

  const outputBase64 = await imageInputToBase64(outputImage, outputMime);
  await chrome.downloads.download({
    url: `data:${outputMime};base64,${outputBase64}`,
    filename: outputFilename,
    saveAs: false,
    conflictAction: 'uniquify',
  });
};
