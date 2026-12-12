import { DEFAULT_IMAGE_QUALITY, resolveQualityPreset } from '@/shared/quality';
import { readSettingsEnvelope } from './storage';

/**
 * The 0-100 encoder quality for the user's current quality preset. Used by export paths that
 * re-encode a finished capture (framing, watermarking) so they match the capture itself.
 */
export const readConfiguredImageQuality = async (): Promise<number> => {
  try {
    const envelope = await readSettingsEnvelope();
    return resolveQualityPreset(envelope.state.settings.qualityPreset).imageQuality;
  } catch (error) {
    console.warn('Could not read quality preset, using default quality:', error);
    return DEFAULT_IMAGE_QUALITY;
  }
};
