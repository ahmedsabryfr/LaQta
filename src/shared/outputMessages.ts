// User-facing toast text for the output action (download / copy / annotate) of a capture.

import type { OutputAction } from '@/types/common';

export const getOutputActionMessage = (
  subject: string,
  action: OutputAction,
  savedLabel = 'saved'
): string => {
  if (action === 'copy') return `${subject} copied to clipboard`;
  if (action === 'annotate') return `${subject} opened in editor`;
  return `${subject} ${savedLabel}`;
};
