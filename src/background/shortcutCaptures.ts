// Region and element screenshot flows triggered by keyboard shortcuts.

import { buildCaptureFilename } from './capture/filename';
import { getOutputActionMessage } from '@/shared/outputMessages';
import { captureRectAt4k } from './capture/screenshot';
import { downloadImage } from './capture/delivery';
import { getCapturePageMetadata } from './capture/pageMetadata';
import { delay } from './device';
import { withDebuggerSession } from './debuggerSession';
import { showToastOnPage } from './notifications';
import { beginOperation, checkCancellation } from './operations';
import { selectAreaRect, editSelectedRegion, selectElementRect } from './selection';
import { incrementScreenshotCount } from './storage';
import { ContentScriptError, toErrorPayload } from '@/errors/laqtaErrors';
import type { CaptureOptions } from '@/types/messages';
import type { MessageResponse } from '@/types/messages';

export const triggerRegionCapture = async (
  tabId: number,
  options: CaptureOptions = {}
): Promise<MessageResponse> => {
  let releaseOperation: (() => void) | undefined;
  try {
    releaseOperation = beginOperation(tabId, 'region-shortcut');
    return await withDebuggerSession(tabId, { restoreScroll: false }, async ({ target }) => {
      const { filenameTitle, filenameHost, ...downloadMetadata } =
        await getCapturePageMetadata(tabId);

      const rect = await selectAreaRect(tabId);
      if (!rect) {
        throw new ContentScriptError({
          code: 'SELECTION_CANCELLED',
          userMessage: 'Selection cancelled.',
          technicalMessage: 'Region selection cancelled',
          severity: 'info',
          retryable: true,
          source: 'background',
        });
      }

      const final = await editSelectedRegion(tabId, rect);
      if (!final || !final.rect) {
        throw new ContentScriptError({
          code: 'SELECTION_CANCELLED',
          userMessage: 'Selection cancelled.',
          technicalMessage: 'Region edit cancelled',
          severity: 'info',
          retryable: true,
          source: 'background',
        });
      }

      if (options.delayMs) {
        await delay(options.delayMs);
      }

      checkCancellation(tabId);
      const { base64, width, height, scale } = await captureRectAt4k(target, final.rect, options);
      const { filename, mime } = buildCaptureFilename({
        kind: 'region',
        title: filenameTitle,
        host: filenameHost,
        width,
        height,
        options: { imageFormat: options.imageFormat },
      });

      const outputAction = final.action || 'download';
      await downloadImage(base64, filename, mime, {
        outputAction,
        tabId,
        width,
        height,
        captureScale: scale,
        ...downloadMetadata,
      });

      await showToastOnPage(tabId, {
        message: getOutputActionMessage('Region', outputAction, 'screenshot saved'),
        variant: 'success',
      });
      await incrementScreenshotCount();

      return { ok: true };
    });
  } catch (error) {
    console.error('Region capture error:', error);
    const payload = toErrorPayload(error, 'background', {
      code: 'CAPTURE_FAILED',
      userMessage: 'Region capture failed.',
      severity: 'error',
    });
    await showToastOnPage(tabId, {
      message: payload.userMessage,
      variant:
        payload.severity === 'warning' ? 'warning' : payload.severity === 'info' ? 'info' : 'error',
      duration: 4000,
    });
    return { ok: false, error: payload };
  } finally {
    releaseOperation?.();
  }
};

export const triggerElementCapture = async (
  tabId: number,
  options: CaptureOptions = {}
): Promise<MessageResponse> => {
  let releaseOperation: (() => void) | undefined;
  try {
    releaseOperation = beginOperation(tabId, 'element-shortcut');
    return await withDebuggerSession(tabId, { restoreScroll: false }, async ({ target }) => {
      const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);
      const allowEditInSelection = options.allowEditInSelection !== false;

      const preRect = await selectElementRect(tabId);
      if (!preRect) {
        throw new ContentScriptError({
          code: 'SELECTION_CANCELLED',
          userMessage: 'Selection cancelled.',
          technicalMessage: 'Element selection cancelled',
          severity: 'info',
          retryable: true,
          source: 'background',
        });
      }

      const edited = await editSelectedRegion(tabId, preRect, {
        allowEdit: allowEditInSelection,
      });
      if (!edited || !edited.rect) {
        throw new ContentScriptError({
          code: 'SELECTION_CANCELLED',
          userMessage: 'Selection cancelled.',
          technicalMessage: 'Element region edit cancelled',
          severity: 'info',
          retryable: true,
          source: 'background',
        });
      }

      checkCancellation(tabId);
      const { base64, width, height, scale } = await captureRectAt4k(target, edited.rect, options);
      const { filename, mime } = buildCaptureFilename({
        kind: 'element',
        title: filenameTitle,
        options: { imageFormat: options.imageFormat },
      });

      const requestedAction = edited.action || 'download';
      const outputAction =
        !allowEditInSelection && requestedAction === 'annotate' ? 'download' : requestedAction;

      await downloadImage(base64, filename, mime, {
        ...options,
        outputAction,
        tabId,
        width,
        height,
        captureScale: scale,
        ...downloadMetadata,
      });

      await showToastOnPage(tabId, {
        message: getOutputActionMessage('Element', outputAction, 'screenshot saved'),
        variant: 'success',
      });
      await incrementScreenshotCount();

      return { ok: true };
    });
  } catch (error) {
    console.error('Element capture error:', error);
    const payload = toErrorPayload(error, 'background', {
      code: 'CAPTURE_FAILED',
      userMessage: 'Element capture failed.',
      severity: 'error',
    });
    await showToastOnPage(tabId, {
      message: payload.userMessage,
      variant:
        payload.severity === 'warning' ? 'warning' : payload.severity === 'info' ? 'info' : 'error',
      duration: 4000,
    });
    return { ok: false, error: payload };
  } finally {
    releaseOperation?.();
  }
};
