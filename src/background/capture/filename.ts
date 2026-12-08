// Single place that assembles filename arguments from capture options.

import { buildFilename } from '@/shared/filenameBuilder';
import type { FilenameConfig, FilenameResult } from '@/types/background';
import type { CaptureOptions } from '@/types/messages';

export interface CaptureFilenameContext extends Omit<FilenameConfig, 'prefix' | 'imageFormat'> {
  options: Pick<CaptureOptions, 'prefix' | 'imageFormat'>;
}

export const buildCaptureFilename = ({
  options,
  ...config
}: CaptureFilenameContext): FilenameResult =>
  buildFilename({ ...config, prefix: options.prefix, imageFormat: options.imageFormat });
