// Selection helpers - now uses content script via message passing
// All UI logic is in content.js, these are just message wrappers

import { ContentMessageType } from '@/shared/messageTypes';
import { ContentScriptError, isErrorPayload } from '@/errors/laqtaErrors';
import { sendTabMessageWithTimeout } from '@/shared/messaging';
import type { OutputAction, Rect } from '@/types/common';
import type { MessageResponse, SectionData } from '@/types/messages';

const SELECTION_TIMEOUT_MS = 120000;
const CLEANUP_TIMEOUT_MS = 4000;

interface EditSelectionResult {
  rect: Rect;
  action: OutputAction;
}

interface EditSelectionOptions {
  allowEdit?: boolean;
}

const cleanupSelectionOverlays = async (tabId: number): Promise<void> => {
  try {
    await sendTabMessageWithTimeout(
      tabId,
      { type: ContentMessageType.ClearSelectionOverlays },
      { timeoutMs: CLEANUP_TIMEOUT_MS, source: 'background' }
    );
  } catch (error) {
    console.warn('Selection cleanup failed:', (error as Error)?.message || error);
  }
};

const toSelectionError = (responseError: MessageResponse['error'], fallback: string) => {
  if (responseError && isErrorPayload(responseError)) {
    return new ContentScriptError({
      code: responseError.code,
      userMessage: responseError.userMessage,
      technicalMessage: responseError.technicalMessage || responseError.userMessage,
      severity: responseError.severity,
      retryable: responseError.retryable,
      source: 'background',
    });
  }
  return new ContentScriptError({
    code: 'CONTENT_SCRIPT_UNAVAILABLE',
    userMessage: fallback,
    technicalMessage: typeof responseError === 'string' ? responseError : 'Content script error',
    severity: 'warning',
    retryable: true,
    source: 'background',
  });
};

/**
 * Select an element on the page and return its rect.
 * Triggers element selection UI in content script.
 */
export const selectElementRect = async (tabId: number): Promise<Rect | null> => {
  try {
    const response = await sendTabMessageWithTimeout<MessageResponse<Rect>>(
      tabId,
      { type: ContentMessageType.SelectElementRect },
      { timeoutMs: SELECTION_TIMEOUT_MS, source: 'background' }
    );
    if (!response?.ok) {
      throw toSelectionError(response?.error, 'Element selection failed.');
    }
    return response.result || null;
  } catch (error) {
    await cleanupSelectionOverlays(tabId);
    throw error;
  }
};

/**
 * Select a rectangular area on the page by dragging.
 * Triggers area selection UI in content script.
 */
export const selectAreaRect = async (tabId: number): Promise<Rect | null> => {
  try {
    const response = await sendTabMessageWithTimeout<MessageResponse<Rect>>(
      tabId,
      { type: ContentMessageType.SelectAreaRect },
      { timeoutMs: SELECTION_TIMEOUT_MS, source: 'background' }
    );
    if (!response?.ok) {
      throw toSelectionError(response?.error, 'Area selection failed.');
    }
    return response.result || null;
  } catch (error) {
    await cleanupSelectionOverlays(tabId);
    throw error;
  }
};

/**
 * Edit/adjust a selected region with resize handles and action buttons.
 * Triggers edit region UI in content script.
 * @param {number} tabId - The tab ID
 * @param {Object} initialRect - The initial rect { x, y, width, height }
 * @returns {Promise<{ rect: Object, action: string } | null>}
 */
export const editSelectedRegion = async (
  tabId: number,
  initialRect: Rect,
  options: EditSelectionOptions = {}
): Promise<EditSelectionResult | null> => {
  try {
    const response = await sendTabMessageWithTimeout<MessageResponse<EditSelectionResult>>(
      tabId,
      {
        type: ContentMessageType.EditRegion,
        rect: initialRect,
        allowEdit: options.allowEdit !== false,
      },
      { timeoutMs: SELECTION_TIMEOUT_MS, source: 'background' }
    );
    if (!response?.ok) {
      throw toSelectionError(response?.error, 'Edit region failed.');
    }
    return response.result || null;
  } catch (error) {
    await cleanupSelectionOverlays(tabId);
    throw error;
  }
};

/**
 * Select a section element on the page for responsive capture.
 * Triggers section selection UI in content script.
 * Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
 * feature. See docs/architecture/messages.md#dormant-features.
 */
export const selectSectionElement = async (tabId: number): Promise<SectionData | null> => {
  try {
    const response = await sendTabMessageWithTimeout<MessageResponse<SectionData>>(
      tabId,
      { type: ContentMessageType.SelectSectionElement },
      { timeoutMs: SELECTION_TIMEOUT_MS, source: 'background' }
    );
    if (!response?.ok) {
      throw toSelectionError(response?.error, 'Section selection failed.');
    }
    return response.result || null;
  } catch (error) {
    await cleanupSelectionOverlays(tabId);
    throw error;
  }
};
