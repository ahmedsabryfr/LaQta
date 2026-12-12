// Handlers for interactive selection (section/element/area/region) and the section marker.

import { ContentMessageType } from '@/shared/messageTypes';
import { clearMarkedSection, findMarkedSection, scrollToMarkedSection } from '../section';
import {
  selectSectionElement,
  selectElementRect,
  selectAreaRect,
  editSelectedRegion,
} from '../selection/index';
import { clearSelectionOverlays } from '../selection/cleanup';
import type { ContentMessageHandlers } from './types';

type SelectionMessageType =
  | typeof ContentMessageType.ClearSelectionOverlays
  | typeof ContentMessageType.FindMarkedSection
  | typeof ContentMessageType.ScrollToMarkedSection
  | typeof ContentMessageType.ClearSectionMarker
  | typeof ContentMessageType.SelectSectionElement
  | typeof ContentMessageType.SelectElementRect
  | typeof ContentMessageType.SelectAreaRect
  | typeof ContentMessageType.EditRegion;

export const selectionHandlers: ContentMessageHandlers<SelectionMessageType> = {
  [ContentMessageType.ClearSelectionOverlays]: ({ respondOk }) => {
    clearSelectionOverlays();
    respondOk();
  },
  [ContentMessageType.FindMarkedSection]: ({ respondOk }) => {
    const result = findMarkedSection();
    respondOk({ result });
  },
  [ContentMessageType.ScrollToMarkedSection]: ({ respondOk }) => {
    const result = scrollToMarkedSection();
    respondOk({ result });
  },
  [ContentMessageType.ClearSectionMarker]: ({ respondOk }) => {
    clearMarkedSection();
    respondOk();
  },
  // Dormant: no UI uses section-at-breakpoints capture; kept on purpose for a possible future
  // feature. See docs/architecture/messages.md#dormant-features.
  [ContentMessageType.SelectSectionElement]: async ({ respondOk }) => {
    const result = await selectSectionElement();
    respondOk({ result });
  },
  [ContentMessageType.SelectElementRect]: async ({ respondOk }) => {
    const result = await selectElementRect();
    respondOk({ result });
  },
  [ContentMessageType.SelectAreaRect]: async ({ respondOk }) => {
    const result = await selectAreaRect();
    respondOk({ result });
  },
  [ContentMessageType.EditRegion]: async ({ message, respondOk, respondError }) => {
    if (!message.rect) {
      respondError(new Error('No rect provided'), {
        code: 'INVALID_MESSAGE',
        userMessage: 'No region to edit.',
        severity: 'warning',
      });
      return;
    }
    const result = await editSelectedRegion(message.rect, {
      allowEdit: message.allowEdit !== false,
    });
    respondOk({ result });
  },
};
