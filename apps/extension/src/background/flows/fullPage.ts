import { downloadImage } from '../capture/delivery';
import { getCapturePageMetadata } from '../capture/pageMetadata';
import { withDebuggerSession } from '../debuggerSession';
import { performSequentialCapture } from '../sequentialCapture';
import { showToastOnPage } from '../notifications';
import type { CaptureOptions } from '@/types/messages';
import type { FullPageCapturePreflightResult } from '@/types/capture';
import { buildCaptureFilename } from '../capture/filename';
import { getOutputActionMessage } from '@/shared/outputMessages';
import type { CaptureWhateverSequenceResult, CaptureFullPageWarningResult } from './shared';

export const captureWhateverSequence = async (
  tabId: number,
  options: CaptureOptions = {}
): Promise<
  CaptureWhateverSequenceResult | CaptureFullPageWarningResult | FullPageCapturePreflightResult
> => {
  return withDebuggerSession(tabId, {}, async ({ target }) => {
    const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);

    const result = await performSequentialCapture(target, tabId, options);
    if ('warning' in result || 'preflight' in result) {
      return result;
    }

    const { filename, mime } = buildCaptureFilename({
      kind: 'whatever-combined',
      title: filenameTitle,
      options,
      totalSegments: result.totalSteps,
    });

    const outputAction = options.outputAction || 'download';
    await downloadImage(result.combinedImage, filename, mime, {
      outputAction,
      tabId,
      width: result.viewportWidth,
      height: result.totalHeight,
      captureScale: result.captureScale,
      ...downloadMetadata,
    });
    await showToastOnPage(tabId, {
      message: getOutputActionMessage('Full page capture', outputAction),
      variant: 'success',
      duration: 3200,
    });

    return {
      screenshotCount: result.screenshotCount,
      totalHeight: result.totalHeight,
      viewportHeight: result.viewportHeight,
      viewportWidth: result.viewportWidth,
      captureScale: result.captureScale,
      preferredCaptureScale: result.preferredCaptureScale,
      outputWidth: result.outputWidth,
      outputHeight: result.outputHeight,
      filename,
      combined: true,
    };
  });
};
