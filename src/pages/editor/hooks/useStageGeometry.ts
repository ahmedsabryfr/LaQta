// Derives the stage's on-screen geometry: fit scale, zoom bounds, viewport, display scale, stage
// size and resolution scale.
import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { ImageSize } from '@/types/annotation';
import { deriveResolutionScale } from '../utils/resolutionScale';
import { getZoomBounds, resolveDisplayScale, type ZoomState } from '../utils/zoomMath';
import useFitScale from './useFitScale';
import useViewport from './useViewport';

interface UseStageGeometryParams {
  containerRef: RefObject<HTMLDivElement | null>;
  imageSize: ImageSize;
  zoom: ZoomState;
  devicePixelRatio: number;
  /** Capture density from the payload, when known. */
  pixelDensity?: number;
  /** Width of the image as loaded, so a crop does not change annotation sizes. */
  sourceWidth: number;
  /** Image pixels drawn around the image (the Export panel's frame preview); fit includes them. */
  fitMargin?: { width: number; height: number };
}

const useStageGeometry = ({
  containerRef,
  imageSize,
  zoom,
  devicePixelRatio,
  pixelDensity,
  sourceWidth,
  fitMargin,
}: UseStageGeometryParams) => {
  const marginWidth = fitMargin?.width ?? 0;
  const marginHeight = fitMargin?.height ?? 0;
  const fitSize = useMemo(
    () => ({ width: imageSize.width + marginWidth, height: imageSize.height + marginHeight }),
    [imageSize.height, imageSize.width, marginHeight, marginWidth]
  );
  const fitScale = useFitScale({ containerRef, imageSize: imageSize.width ? fitSize : imageSize });
  const viewport = useViewport({ containerRef, imageSize });

  const resolutionScale = useMemo(
    () => deriveResolutionScale({ pixelDensity, imageWidth: sourceWidth || imageSize.width }),
    [imageSize.width, pixelDensity, sourceWidth]
  );

  const zoomBounds = useMemo(
    () => getZoomBounds(imageSize, fitScale, devicePixelRatio),
    [devicePixelRatio, fitScale, imageSize]
  );
  const displayScale = resolveDisplayScale(zoom, fitScale, zoomBounds) || 1;
  const stageWidth = imageSize.width * displayScale;
  const stageHeight = imageSize.height * displayScale;

  return {
    viewport,
    resolutionScale,
    fitScale,
    zoomBounds,
    displayScale,
    stageWidth,
    stageHeight,
  };
};

export default useStageGeometry;
