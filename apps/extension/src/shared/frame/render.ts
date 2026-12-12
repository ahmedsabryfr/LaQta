// Frame rendering: composes the mesh backdrop (with the window's shadows), the window material,
// toolbar, source image, outlines and watermark.

import { normalizeFrameExportSettings, type FrameExportSettings } from '../../types/settings';
import { fillFrameBackground, drawFrameCardShadow } from './background';
import { drawBrowserChrome } from './browserChrome';
import { FRAME_STROKE_WIDTH_MIN, computeFrameRenderLayout } from './layout';
import { drawRoundedRectPath, traceRoundedRectPath } from './primitives';
import { drawFrameWatermark } from './watermark';
import type { Frame2DContext, FrameLayout, FrameMetadata, FrameSizingContext } from './types';

interface RenderFrameArgs {
  ctx: Frame2DContext;
  source: CanvasImageSource;
  sourceWidth: number;
  sourceHeight: number;
  frameSettings: FrameExportSettings;
  sizingContext?: FrameSizingContext;
  metadata?: FrameMetadata;
  layout?: FrameLayout;
}

export const renderFrame = ({
  ctx,
  source,
  sourceWidth,
  sourceHeight,
  frameSettings,
  sizingContext,
  metadata,
  layout,
}: RenderFrameArgs): void => {
  const normalizedSettings = normalizeFrameExportSettings(frameSettings);
  const resolved =
    layout ||
    computeFrameRenderLayout(sourceWidth, sourceHeight, normalizedSettings, sizingContext);
  const {
    cardX,
    cardY,
    cardWidth,
    cardHeight,
    imageX,
    imageY,
    imageWidth,
    imageHeight,
    scaledRadius,
    scaledInnerRadius,
    scaledStrokeWidth,
    windowStyle,
    palette,
  } = resolved;
  const hairline = Math.max(FRAME_STROKE_WIDTH_MIN, scaledStrokeWidth);

  // Step 1: Background (the window shadows are blended into its pixels when possible)
  const shadowsPainted = fillFrameBackground(ctx, resolved);

  // Step 2: Window material, plus the canvas shadows when step 1 could not paint them
  drawFrameCardShadow(ctx, resolved, shadowsPainted);

  // Step 3: Clip to the window
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
  ctx.clip();

  // Steps 4-7: Toolbar, navigation glyphs, address pill and text
  drawBrowserChrome(ctx, resolved, normalizedSettings, metadata);

  // Step 8: The screenshot, 1:1 at an integer position unless the layout was downscaled. Never
  // shrink it to fit a stroke or the gutter: even a 1-3px resize resamples the whole screenshot
  // and makes framed exports visibly softer than raw ones. An inset window clips the page to its
  // own smaller radius and outlines it with a hairline inside the page, so a white page still
  // separates from the tinted material.
  if (windowStyle === 'inset') {
    ctx.save();
    drawRoundedRectPath(ctx, imageX, imageY, imageWidth, imageHeight, scaledInnerRadius);
    ctx.clip();
    ctx.drawImage(source, imageX, imageY, imageWidth, imageHeight);
    ctx.restore();
    drawRoundedRectPath(
      ctx,
      imageX + hairline / 2,
      imageY + hairline / 2,
      imageWidth - hairline,
      imageHeight - hairline,
      Math.max(0, scaledInnerRadius - hairline / 2)
    );
    ctx.strokeStyle = palette.pageStroke;
    ctx.lineWidth = hairline;
    ctx.stroke();
  } else {
    ctx.drawImage(source, imageX, imageY, imageWidth, imageHeight);
  }
  ctx.restore();

  // Step 9: Window outline. Inset windows take it just inside the edge, on their own material.
  // A flat window would put that on screenshot pixels, so it goes just outside the edge
  // (even-odd clip) instead, and only when there is padding to hold it.
  ctx.save();
  if (windowStyle === 'inset') {
    drawRoundedRectPath(
      ctx,
      cardX + hairline / 2,
      cardY + hairline / 2,
      cardWidth - hairline,
      cardHeight - hairline,
      Math.max(0, scaledRadius - hairline / 2)
    );
    ctx.strokeStyle = palette.outerStroke;
    ctx.lineWidth = hairline;
    ctx.stroke();
  } else if (resolved.scaledPadding > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, resolved.canvasWidth, resolved.canvasHeight);
    traceRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
    ctx.clip('evenodd');
    drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
    ctx.strokeStyle = palette.outerStroke;
    ctx.lineWidth = hairline * 2;
    ctx.stroke();
  }
  ctx.restore();

  // Step 10: Watermark
  if (normalizedSettings.watermarkEnabled) {
    drawFrameWatermark(ctx, resolved);
  }
};
