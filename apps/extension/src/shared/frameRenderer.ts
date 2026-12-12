// Public entry for frame rendering; the implementation lives in ./frame/.
export type { FrameLayout, FrameSizingContext } from './frame/types';
export {
  computeFrameDownScale,
  computeFrameRenderLayout,
  resolveFrameDensity,
} from './frame/layout';
export { renderFrame } from './frame/render';
export { renderRawWatermark } from './frame/watermark';
