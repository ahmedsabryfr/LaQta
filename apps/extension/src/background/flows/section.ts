// Section capture flow: scroll to the marked section and capture it at each breakpoint.
// Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
// feature. See docs/architecture/messages.md#dormant-features.

import { DEFAULT_IMAGE_QUALITY } from '@/shared/quality';
import { ContentMessageType } from '@/shared/messageTypes';
import { normalizeFormat } from '@/shared/filenameBuilder';
import { computeOutputDimsAndScale } from '../capture/output';
import { downloadImage } from '../capture/delivery';
import { getCapturePageMetadata } from '../capture/pageMetadata';
import { delay, sendDebuggerCommand, setDeviceMetrics } from '../device';
import { withDebuggerSession } from '../debuggerSession';
import { sendTabMessageWithTimeout } from '@/shared/messaging';
import { checkCancellation } from '../operations';
import { showToastOnPage } from '../notifications';
import { incrementScreenshotCount } from '../storage';
import type { CaptureOptions } from '@/types/messages';
import { buildCaptureFilename } from '../capture/filename';

interface SectionData {
  found: boolean;
  rect: { x: number; y: number; width: number; height: number };
  fixedHeader?: { height: number };
}

export const captureSectionBreakpoints = async (
  tabId: number,
  options: CaptureOptions
): Promise<{ capturedCount: number }> => {
  return withDebuggerSession(tabId, {}, async ({ target }) => {
    try {
      const { filenameTitle, ...downloadMetadata } = await getCapturePageMetadata(tabId);
      let capturedCount = 0;

      for (const bp of options.breakpoints || []) {
        const width = Math.max(1, Math.floor(bp.width));
        const height = Math.max(1, Math.floor(bp.height));

        checkCancellation(tabId);
        await setDeviceMetrics(target, { width, height, scale: 1, mobile: false });
        await delay(options.delayMs || 400);

        try {
          await sendTabMessageWithTimeout(
            tabId,
            { type: ContentMessageType.ScrollToMarkedSection },
            { timeoutMs: 6000, source: 'background' }
          );
        } catch (e) {
          console.warn('Could not scroll to section:', (e as Error).message);
        }

        await delay(150);

        let sectionData: SectionData | undefined;
        try {
          const response = await sendTabMessageWithTimeout<{ result?: SectionData }>(
            tabId,
            { type: ContentMessageType.FindMarkedSection },
            { timeoutMs: 6000, source: 'background' }
          );
          sectionData = response?.result;
        } catch (e) {
          console.warn('Could not find section:', (e as Error).message);
          continue;
        }

        if (!sectionData || !sectionData.found) {
          continue;
        }

        const headerHeight = Math.round(sectionData.fixedHeader?.height || 0);
        const captureHeight = Math.max(1, Math.round(sectionData.rect.height + headerHeight));
        const { outW, outH, scale } = computeOutputDimsAndScale(width, captureHeight, options);
        const clipY = Math.max(0, Math.round(sectionData.rect.y - headerHeight));

        const { data } = (await sendDebuggerCommand(target, 'Page.captureScreenshot', {
          format: normalizeFormat(options.imageFormat || 'jpeg'),
          quality: options.imageQuality || DEFAULT_IMAGE_QUALITY,
          fromSurface: true,
          captureBeyondViewport: true,
          optimizeForSpeed: false,
          clip: {
            x: 0,
            y: clipY,
            width,
            height: captureHeight,
            scale: scale || 1,
          },
        })) as { data: string };

        const { filename, mime } = buildCaptureFilename({
          kind: 'section',
          title: filenameTitle,
          options,
          breakpoint: { width, height },
        });

        await downloadImage(data, filename, mime, {
          outputAction: 'download',
          tabId,
          width: outW,
          height: outH,
          captureScale: scale,
          ...downloadMetadata,
        });
        await incrementScreenshotCount();
        capturedCount += 1;
      }

      if (capturedCount > 0) {
        await showToastOnPage(tabId, {
          message: `Section captured at ${capturedCount} breakpoint${capturedCount > 1 ? 's' : ''}`,
          variant: 'success',
        });
      }

      return { capturedCount };
    } finally {
      try {
        await sendTabMessageWithTimeout(
          tabId,
          { type: ContentMessageType.ClearSectionMarker },
          { timeoutMs: 4000, source: 'background' }
        );
      } catch (e) {
        console.warn('Could not clear section marker:', (e as Error).message);
      }
    }
  });
};
