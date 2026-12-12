// Handlers for messages that start an interactive selection (section, element, region).

import { BackgroundMessageType } from '@/shared/messageTypes';
import { buildCaptureFilename } from '../capture/filename';
import { getOutputActionMessage } from '@/shared/outputMessages';
import { captureSectionBreakpoints } from '../flows/section';
import { captureRectAt4k } from '../capture/screenshot';
import { downloadImage } from '../capture/delivery';
import { getCapturePageMetadata } from '../capture/pageMetadata';
import { delay } from '../device';
import { withDebuggerSession } from '../debuggerSession';
import { showToastOnPage } from '../notifications';
import { beginOperation, checkCancellation, withCancellation } from '../operations';
import {
  selectAreaRect,
  editSelectedRegion,
  selectElementRect,
  selectSectionElement,
} from '../selection';
import { incrementScreenshotCount } from '../storage';
import { ContentScriptError, toErrorPayload } from '@/errors/laqtaErrors';
import type { MessageHandlerMap } from './types';
import type { Rect } from '@/types/common';

export const selectionHandlers: MessageHandlerMap = {
  // Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
  // feature. See docs/architecture/messages.md#dormant-features.
  [BackgroundMessageType.SelectAndCaptureSection]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        const sectionData = await selectSectionElement(message.tabId);
        if (!sectionData) {
          throw new ContentScriptError({
            code: 'SELECTION_CANCELLED',
            userMessage: 'Section selection cancelled.',
            technicalMessage: 'Section selection cancelled',
            severity: 'info',
            retryable: true,
            source: 'background',
            context: { tabId: message.tabId, operation: 'sectionCapture' },
          });
        }

        const options = {
          ...message.options,
          sectionId: sectionData.sectionId,
        };
        await withCancellation(
          message.tabId,
          BackgroundMessageType.CaptureSectionBreakpoints,
          async () => {
            await captureSectionBreakpoints(message.tabId, options);
          }
        );

        respondOk();
      } catch (e) {
        const payload = toErrorPayload(e, 'background', {
          code: 'CAPTURE_FAILED',
          userMessage: 'Section capture failed.',
          severity: 'error',
        });
        if (message.options?.notifyOnError !== false) {
          await showToastOnPage(message.tabId, {
            message: payload.userMessage,
            variant:
              payload.severity === 'warning'
                ? 'warning'
                : payload.severity === 'info'
                  ? 'info'
                  : 'error',
            duration: 4000,
          });
        }
        respondError(e, {
          code: payload.code,
          userMessage: payload.userMessage,
          severity: payload.severity,
        });
      }
    },
  },
  // Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
  // feature. See docs/architecture/messages.md#dormant-features.
  [BackgroundMessageType.SelectSection]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      try {
        const result = await selectSectionElement(message.tabId);
        if (!result) {
          throw new ContentScriptError({
            code: 'SELECTION_CANCELLED',
            userMessage: 'Selection cancelled.',
            technicalMessage: 'Section selection cancelled',
            severity: 'info',
            retryable: true,
            source: 'background',
            context: { tabId: message.tabId, operation: 'sectionSelect' },
          });
        } else {
          respondOk({ result });
        }
      } catch (e) {
        respondError(e, {
          code: 'SELECTION_CANCELLED',
          userMessage: 'Selection failed.',
          severity: 'warning',
        });
      }
    },
  },
  [BackgroundMessageType.CaptureElement]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      let releaseOperation: (() => void) | undefined;
      try {
        releaseOperation = beginOperation(message.tabId, BackgroundMessageType.CaptureElement);
        await withDebuggerSession(message.tabId, { restoreScroll: false }, async ({ target }) => {
          const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(
            message.tabId
          );
          const allowEditInSelection = message.options?.allowEditInSelection !== false;

          const preRect = await selectElementRect(message.tabId);
          if (!preRect) {
            throw new ContentScriptError({
              code: 'SELECTION_CANCELLED',
              userMessage: 'Selection cancelled.',
              technicalMessage: 'Element selection cancelled',
              severity: 'info',
              retryable: true,
              source: 'background',
              context: { tabId: message.tabId, operation: 'elementCapture' },
            });
          }
          const edited = await editSelectedRegion(message.tabId, preRect, {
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
              context: { tabId: message.tabId, operation: 'elementCapture' },
            });
          }

          checkCancellation(message.tabId);
          const { base64, width, height, scale } = await captureRectAt4k(
            target,
            edited.rect,
            message.options || {}
          );
          const { filename, mime } = buildCaptureFilename({
            kind: 'element',
            title: filenameTitle,
            options: message.options || {},
          });

          const requestedAction = edited.action || 'download';
          const outputAction =
            !allowEditInSelection && requestedAction === 'annotate' ? 'download' : requestedAction;
          await downloadImage(base64, filename, mime, {
            ...(message.options || {}),
            outputAction,
            tabId: message.tabId,
            width,
            height,
            captureScale: scale,
            ...downloadMetadata,
          });
          await incrementScreenshotCount();
          await showToastOnPage(message.tabId, {
            message: getOutputActionMessage('Element', outputAction, 'screenshot saved'),
            variant: 'success',
          });
          respondOk();
        });
      } catch (e) {
        const payload = toErrorPayload(e, 'background', {
          code: 'CAPTURE_FAILED',
          userMessage: 'Element capture failed.',
          severity: 'error',
        });
        if (message.options?.notifyOnError !== false) {
          await showToastOnPage(message.tabId, {
            message: payload.userMessage,
            variant:
              payload.severity === 'warning'
                ? 'warning'
                : payload.severity === 'info'
                  ? 'info'
                  : 'error',
            duration: 4000,
          });
        }
        respondError(e, {
          code: payload.code,
          userMessage: payload.userMessage,
          severity: payload.severity,
        });
      } finally {
        releaseOperation?.();
      }
    },
  },
  [BackgroundMessageType.CaptureRegion]: {
    requiresTab: true,
    handle: async ({ message, respondOk, respondError }) => {
      let releaseOperation: (() => void) | undefined;
      try {
        releaseOperation = beginOperation(message.tabId, BackgroundMessageType.CaptureRegion);
        await withDebuggerSession(message.tabId, { restoreScroll: false }, async ({ target }) => {
          const { filenameTitle, filenameHost, ...downloadMetadata } = await getCapturePageMetadata(
            message.tabId
          );

          let rect: Rect | null | undefined = message.options?.preselectedRegion;
          let final;
          if (!rect) {
            rect = await selectAreaRect(message.tabId);
            if (!rect) {
              throw new ContentScriptError({
                code: 'SELECTION_CANCELLED',
                userMessage: 'Selection cancelled.',
                technicalMessage: 'Region selection cancelled',
                severity: 'info',
                retryable: true,
                source: 'background',
                context: { tabId: message.tabId, operation: 'regionCapture' },
              });
            }
            final = await editSelectedRegion(message.tabId, rect);
            if (!final || !final.rect) {
              throw new ContentScriptError({
                code: 'SELECTION_CANCELLED',
                userMessage: 'Selection cancelled.',
                technicalMessage: 'Region edit cancelled',
                severity: 'info',
                retryable: true,
                source: 'background',
                context: { tabId: message.tabId, operation: 'regionCapture' },
              });
            }
          } else {
            rect.y = Math.max(0, rect.y - 30);
            rect.height = rect.height + 30;
            final = { rect, action: message.options?.autoAction || 'download' };
          }

          if (message.options?.delayMs) {
            await delay(message.options.delayMs);
          }

          checkCancellation(message.tabId);
          const { base64, width, height, scale } = await captureRectAt4k(
            target,
            final.rect,
            message.options || {}
          );
          const { filename, mime } = buildCaptureFilename({
            kind: 'region',
            title: filenameTitle,
            host: filenameHost,
            width,
            height,
            options: message.options || {},
          });
          const outputAction = final.action || 'download';
          await downloadImage(base64, filename, mime, {
            ...(message.options || {}),
            outputAction,
            tabId: message.tabId,
            width,
            height,
            captureScale: scale,
            ...downloadMetadata,
          });
          await incrementScreenshotCount();
          await showToastOnPage(message.tabId, {
            message: getOutputActionMessage('Region', outputAction, 'screenshot saved'),
            variant: 'success',
          });
          respondOk();
        });
      } catch (e) {
        const payload = toErrorPayload(e, 'background', {
          code: 'CAPTURE_FAILED',
          userMessage: 'Region capture failed.',
          severity: 'error',
        });
        if (message.options?.notifyOnError !== false) {
          await showToastOnPage(message.tabId, {
            message: payload.userMessage,
            variant:
              payload.severity === 'warning'
                ? 'warning'
                : payload.severity === 'info'
                  ? 'info'
                  : 'error',
            duration: 4000,
          });
        }
        respondError(e, {
          code: payload.code,
          userMessage: payload.userMessage,
          severity: payload.severity,
        });
      } finally {
        releaseOperation?.();
      }
    },
  },
};
