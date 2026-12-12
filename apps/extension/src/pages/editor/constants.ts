import type { MultiImageCompositionSettings, TextStyleMode } from '@/types/annotation';

export const EDITOR_PAYLOAD_STORAGE_KEY = 'laqta-annotation-payload';

// Zoom levels and limits live in utils/zoomMath.ts.
/** Image width, in px, at which annotation sizes are 1x; larger images scale them up. */
export const RESOLUTION_BASELINE_WIDTH = 1440;
/** Space, in px, kept free around the image when fitting it to the canvas area. */
export const FIT_INSET = 32;

export const DEFAULT_SPOTLIGHT_DIM_OPACITY = 0.55;
export const DEFAULT_TEXT_STYLE: TextStyleMode = 'halo';

export const COLOR_PRESETS = [
  '#ef4444',
  '#f97316',
  '#facc15',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#0f172a',
  '#ffffff',
];

export const SNAP_THRESHOLD = 8;
export const MINIMAP_WIDTH = 180;
export const MINIMAP_MAX_HEIGHT = 180;

export const DEFAULT_MULTI_IMAGE_SETTINGS: MultiImageCompositionSettings = {
  layout: 'vertical-stack',
  numberingEnabled: true,
  gap: 24,
  padding: 32,
  background: '#f8fafc',
  cardRadius: 20,
  cardShadow: true,
  targetWidth: 1440,
};
