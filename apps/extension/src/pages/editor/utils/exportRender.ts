// Renders the export canvas: the working image copied 1:1, with the annotation layer drawn
// over it at image resolution. The stage itself is never resampled.
import type Konva from 'konva';
import { getExportFitScale } from './exportComposer';
import { planResampleSteps } from './exportSize';

/** Konva name of the layer that holds every annotation (and nothing from the base image). */
export const ANNOTATION_LAYER_NAME = 'annotation-layer';

/** Konva name for nodes that only guide the editor (placeholders) and never reach an export. */
export const EXPORT_HIDDEN_NAME = 'export-hidden';

export interface ExportRenderPlan {
  /** Output canvas size in pixels: the image size, or less when browser limits force a downscale. */
  width: number;
  height: number;
  /** True when the output is smaller than the image. */
  downscaled: boolean;
  /** Output pixels per stage pixel, passed to Konva when rendering the annotation layer. */
  pixelRatio: number;
  /** Stage-space size of the annotation render; sized so Konva's canvas lands on `width` x `height`. */
  stageClipWidth: number;
  stageClipHeight: number;
}

/**
 * Konva sizes its render canvas as `clip * pixelRatio`, and the canvas truncates that to an
 * integer, so a product like 899.9999 becomes 899. Half a pixel of slack makes the truncation
 * land on the intended size whatever the floating-point error.
 */
const CLIP_SLACK_PX = 0.5;

export const planExportRender = (
  imageWidth: number,
  imageHeight: number,
  displayScale: number
): ExportRenderPlan => {
  const sourceWidth = Math.max(1, Math.round(imageWidth));
  const sourceHeight = Math.max(1, Math.round(imageHeight));
  const fit = getExportFitScale(sourceWidth, sourceHeight);
  const width = fit < 1 ? Math.max(1, Math.floor(sourceWidth * fit)) : sourceWidth;
  const height = fit < 1 ? Math.max(1, Math.floor(sourceHeight * fit)) : sourceHeight;
  const safeDisplayScale = displayScale > 0 && Number.isFinite(displayScale) ? displayScale : 1;
  // Image pixels per stage pixel is 1 / displayScale; the downscale shrinks it further.
  const pixelRatio = width / sourceWidth / safeDisplayScale;

  return {
    width,
    height,
    downscaled: width !== sourceWidth || height !== sourceHeight,
    pixelRatio,
    stageClipWidth: (width + CLIP_SLACK_PX) / pixelRatio,
    stageClipHeight: (height + CLIP_SLACK_PX) / pixelRatio,
  };
};

interface RenderExportCanvasArgs {
  stage: Konva.Stage;
  image: CanvasImageSource;
  plan: ExportRenderPlan;
}

export const renderExportCanvas = ({
  stage,
  image,
  plan,
}: RenderExportCanvasArgs): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error('Failed to get export context');
  }

  if (plan.downscaled) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, plan.width, plan.height);
  } else {
    ctx.drawImage(image, 0, 0);
  }

  const layer = stage.findOne<Konva.Layer>(`.${ANNOTATION_LAYER_NAME}`);
  if (layer) {
    const hidden = layer.find(`.${EXPORT_HIDDEN_NAME}`).filter((node) => node.visible());
    hidden.forEach((node) => node.visible(false));
    let overlay: HTMLCanvasElement;
    try {
      overlay = layer.toCanvas({
        x: 0,
        y: 0,
        width: plan.stageClipWidth,
        height: plan.stageClipHeight,
        pixelRatio: plan.pixelRatio,
      });
    } finally {
      hidden.forEach((node) => node.visible(true));
    }
    try {
      ctx.drawImage(overlay, 0, 0);
    } finally {
      overlay.width = 0;
      overlay.height = 0;
    }
  }

  return canvas;
};

/**
 * Shrinks a finished export canvas to `width` x `height` with high-quality smoothing, halving at
 * most per step (see `planResampleSteps`). The source canvas is left as it is. Used for the 1×
 * and custom sizes only; the original size never goes through here.
 */
export const resampleCanvas = (
  source: HTMLCanvasElement,
  width: number,
  height: number
): HTMLCanvasElement => {
  const steps = planResampleSteps(source.width, source.height, width, height);
  let current: HTMLCanvasElement = source;
  for (const step of steps) {
    const next = document.createElement('canvas');
    next.width = step.width;
    next.height = step.height;
    const ctx = next.getContext('2d');
    if (!ctx) {
      next.width = 0;
      next.height = 0;
      throw new Error('Failed to get resample context');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(current, 0, 0, step.width, step.height);
    if (current !== source) {
      current.width = 0;
      current.height = 0;
    }
    current = next;
  }
  return current;
};
