// One dim layer for all spotlights, with every hole punched out via the even-odd fill rule, and
// an optional blur of everything outside the holes.
import type { Context } from 'konva/lib/Context';
import { Shape } from 'react-konva';
import type { SpotlightShape } from '@/types/annotation';
import { DEFAULT_SPOTLIGHT_DIM_OPACITY } from '../../constants';
import { getSpotlightHole, traceRoundedRect } from './spotlightGeometry';

/**
 * A single dim layer for every spotlight, with all holes punched out of it via
 * the even-odd fill rule. One overlay per spotlight would dim the other
 * spotlights' holes and darken the shared area once per spotlight, and a
 * four-rect frame would leave the rounded corners of a hole undimmed.
 */
interface SpotlightDimOverlayProps {
  spotlights: SpotlightShape[];
  image: HTMLImageElement;
  displayScale: number;
  imageWidth: number;
  imageHeight: number;
  stageWidth: number;
  stageHeight: number;
}

/** Blur strength, in image pixels, for an image this wide: soft but still recognisable. */
export const getSpotlightBlurRadius = (imageWidth: number) => Math.max(4, imageWidth / 240);

let blurSource: HTMLCanvasElement | null = null;
let blurTarget: HTMLCanvasElement | null = null;

const sized = (canvas: HTMLCanvasElement | null, width: number, height: number) => {
  const next = canvas ?? document.createElement('canvas');
  if (next.width !== width || next.height !== height) {
    next.width = width;
    next.height = height;
  }
  return next;
};

/**
 * Blurs what the viewer sees under the overlay (the image plus what the layer holds so far:
 * highlights and redactions) and paints it back over the layer. The blurred copy is laid over
 * the sharp one, so the image edges, where the blur fades out, stay opaque. The caller clips to
 * the area outside the holes.
 */
const paintBlurredBackdrop = (
  native: CanvasRenderingContext2D,
  image: HTMLImageElement,
  imageStageWidth: number,
  imageStageHeight: number,
  blurStagePx: number
) => {
  const transform = native.getTransform();
  const width = native.canvas.width;
  const height = native.canvas.height;
  if (!(width > 0 && height > 0)) return;

  blurSource = sized(blurSource, width, height);
  const source = blurSource.getContext('2d');
  blurTarget = sized(blurTarget, width, height);
  const target = blurTarget.getContext('2d');
  if (!source || !target) return;

  source.setTransform(1, 0, 0, 1, 0, 0);
  source.clearRect(0, 0, width, height);
  source.setTransform(transform);
  source.drawImage(image, 0, 0, imageStageWidth, imageStageHeight);
  source.setTransform(1, 0, 0, 1, 0, 0);
  source.drawImage(native.canvas, 0, 0);

  target.setTransform(1, 0, 0, 1, 0, 0);
  target.clearRect(0, 0, width, height);
  target.drawImage(blurSource, 0, 0);
  target.filter = `blur(${blurStagePx * transform.a}px)`;
  target.drawImage(blurSource, 0, 0);
  target.filter = 'none';

  native.save();
  native.setTransform(1, 0, 0, 1, 0, 0);
  native.drawImage(blurTarget, 0, 0);
  native.restore();
};

const SpotlightDimOverlay = ({
  spotlights,
  image,
  displayScale,
  imageWidth,
  imageHeight,
  stageWidth,
  stageHeight,
}: SpotlightDimOverlayProps) => {
  if (!spotlights.length) return null;

  const dimmers = spotlights.filter((shape) => (shape.effect ?? 'dim') !== 'blur');
  const blurs = spotlights.some((shape) => shape.effect === 'blur' || shape.effect === 'both');
  const strongest = dimmers.reduce(
    (alpha, shape) => Math.max(alpha, shape.dimOpacity ?? DEFAULT_SPOTLIGHT_DIM_OPACITY),
    0
  );
  // Neutral black: a tinted dim shifts the colours of the page around the spotlight.
  const fill = dimmers.length
    ? `rgba(0, 0, 0, ${Math.min(0.95, Math.max(0.05, strongest))})`
    : null;
  const holes = spotlights.map((shape) => getSpotlightHole(shape, displayScale));

  const traceOutside = (ctx: Context) => {
    ctx.beginPath();
    ctx.rect(0, 0, stageWidth, stageHeight);
    holes.forEach((hole) => {
      traceRoundedRect(ctx, hole.x, hole.y, hole.width, hole.height, hole.radius);
    });
  };

  return (
    <Shape
      listening={false}
      sceneFunc={(ctx) => {
        if (blurs) {
          const native = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
          native.save();
          traceOutside(ctx);
          native.clip('evenodd');
          paintBlurredBackdrop(
            native,
            image,
            imageWidth * displayScale,
            imageHeight * displayScale,
            getSpotlightBlurRadius(imageWidth) * displayScale
          );
          native.restore();
        }
        if (fill) {
          traceOutside(ctx);
          ctx.setAttr('fillStyle', fill);
          ctx.fill('evenodd');
        }
      }}
    />
  );
};

export default SpotlightDimOverlay;
