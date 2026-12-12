// Tracks sticky/fixed elements converted by this content script so they can always be restored.

import type { ConvertedElement } from '@/types/background';
import { convertStickyElements, restoreConvertedElements } from './sticky';

let globalConvertedElements: ConvertedElement[] = [];

/** Convert sticky elements and remember them for later restoration. */
export const convertAndTrackStickyElements = (): ConvertedElement[] => {
  const convertedElements = convertStickyElements();
  globalConvertedElements = globalConvertedElements.concat(convertedElements);
  return convertedElements;
};

/**
 * Global tracking is the source of truth: the background may have lost the
 * converted list (e.g. the convert request timed out). Restoring is idempotent,
 * so an explicit list is applied afterwards for anything not tracked here.
 */
export const restoreTrackedAndExplicit = (explicit: ConvertedElement[] | undefined): void => {
  const globalElements = globalConvertedElements;
  globalConvertedElements = [];
  restoreConvertedElements(globalElements);
  restoreConvertedElements(explicit);
};

/** Restore tracked elements without clearing the list (used on unload/disconnect). */
export const restoreTrackedIfAny = (): void => {
  if (globalConvertedElements.length > 0) {
    restoreConvertedElements(globalConvertedElements);
  }
};
