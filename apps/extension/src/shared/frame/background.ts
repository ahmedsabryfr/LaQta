// Frame backdrop painting: the canvas background (mesh, with the window's shadows blended into
// its pixels) and the window material.

import { buildGradientLut, fillGradientPixels, packRgb, parseHexColor } from './gradient';
import { createMeshRaster } from './mesh';
import { createAmbientShadow, createContactShadow } from './shadow';
import { drawRoundedRectPath } from './primitives';
import type { Frame2DContext, FrameLayout } from './types';

const BAND_PIXEL_BUDGET = 1 << 20;
const BAND_ROWS_MAX = 256;
// Pixels this close to the card edge are still blended with the backdrop (antialiasing,
// rounded corners), so only the card interior inside this margin may be skipped.
const CARD_INTERIOR_MARGIN = 2;

type RegionFiller = (out: Uint32Array, x: number, y: number, w: number, rows: number) => void;

/**
 * Paints computed pixels in row bands with putImageData so Skia never dithers them. The opaque
 * card covers its interior later, so that area is left unpainted; the margin keeps rounded
 * corners and edge antialiasing over real backdrop pixels.
 */
const paintBands = (ctx: Frame2DContext, layout: FrameLayout, fillRegion: RegionFiller): void => {
  const { canvasWidth: width, canvasHeight: height } = layout;
  const bandRows = Math.max(1, Math.min(BAND_ROWS_MAX, Math.floor(BAND_PIXEL_BUDGET / width)));
  const buffer = new Uint32Array(width * bandRows);

  const inset = layout.scaledRadius + CARD_INTERIOR_MARGIN;
  const innerLeft = Math.max(0, Math.ceil(layout.cardX + inset));
  const innerRight = Math.min(width, Math.floor(layout.cardX + layout.cardWidth - inset));
  const innerTop = Math.max(0, Math.ceil(layout.cardY + inset));
  const innerBottom = Math.min(height, Math.floor(layout.cardY + layout.cardHeight - inset));
  const hasInterior = innerLeft < innerRight && innerTop < innerBottom;

  const paint = (x: number, y: number, w: number, rows: number) => {
    if (w <= 0 || rows <= 0) return;
    fillRegion(buffer, x, y, w, rows);
    const bytes = new Uint8ClampedArray(buffer.buffer, 0, w * rows * 4);
    ctx.putImageData(new ImageData(bytes, w, rows), x, y);
  };
  const paintSpan = (yStart: number, yEnd: number, skipInterior: boolean) => {
    for (let y = yStart; y < yEnd; y += bandRows) {
      const rows = Math.min(bandRows, yEnd - y);
      if (skipInterior) {
        paint(0, y, innerLeft, rows);
        paint(innerRight, y, width - innerRight, rows);
      } else {
        paint(0, y, width, rows);
      }
    }
  };

  if (hasInterior) {
    paintSpan(0, innerTop, false);
    paintSpan(innerTop, innerBottom, true);
    paintSpan(innerBottom, height, false);
  } else {
    paintSpan(0, height, false);
  }
};

/** Gaussian sigma of a canvas shadowBlur value (the HTML spec defines sigma as blur / 2). */
const blurToSigma = (blur: number): number => blur / 2;

/** Both window shadows as pixel passes, or null when there is no padding to cast them into. */
const cardShadowsFor = (layout: FrameLayout) => {
  const { background } = layout;
  const tint = parseHexColor(background.shadowTint);
  if (!tint || layout.scaledPadding <= 0) return null;
  const card = { x: layout.cardX, width: layout.cardWidth, height: layout.cardHeight };
  return [
    createAmbientShadow(
      {
        ...card,
        y: layout.cardY + layout.scaledShadowOffsetY,
        sigma: blurToSigma(layout.scaledShadowBlur),
        rgb: tint,
        alpha: background.ambientAlpha,
      },
      layout.canvasWidth
    ),
    createContactShadow({
      ...card,
      y: layout.cardY + layout.scaledContactOffsetY,
      sigma: blurToSigma(layout.scaledContactBlur),
      rgb: [0, 0, 0],
      alpha: background.contactAlpha,
      radius: layout.scaledRadius,
    }),
  ].filter((pass) => pass !== null);
};

/**
 * Paints the backdrop. With ImageData available (always, in the extension) every preset is
 * computed per pixel and written with putImageData, and both card shadows are blended into the
 * same pixels (no canvas shadowBlur, which costs tens of ms at 2x). Returns true when the
 * shadows were painted that way, so the shadow step can skip them.
 */
export const fillFrameBackground = (ctx: Frame2DContext, layout: FrameLayout): boolean => {
  const { canvasWidth, canvasHeight, background } = layout;
  const canPutPixels = typeof ImageData !== 'undefined';

  let fillRegion: RegionFiller | null = null;
  if (canPutPixels) {
    if (background.backgroundMode === 'mesh' && background.mesh) {
      const raster = createMeshRaster(
        background.mesh,
        background.meshSpread,
        canvasWidth,
        canvasHeight
      );
      if (raster) fillRegion = raster.fill;
    } else if (background.backgroundMode === 'gradient' && background.backgroundColorB) {
      const colorA = parseHexColor(background.backgroundColorA);
      const colorB = parseHexColor(background.backgroundColorB);
      if (colorA && colorB) {
        const spec = { x0: 0, y0: 0, x1: canvasWidth, y1: canvasHeight, colorA, colorB };
        const lut = buildGradientLut(colorA, colorB);
        fillRegion = (out, x, y, w, rows) => fillGradientPixels(out, lut, spec, x, y, w, rows);
      }
    } else if (background.backgroundMode === 'solid') {
      const solid = parseHexColor(background.backgroundColorA);
      if (solid) {
        const packed = packRgb(solid[0], solid[1], solid[2]);
        fillRegion = (out, _x, _y, w, rows) => out.fill(packed, 0, w * rows);
      }
    }
  }

  if (fillRegion) {
    const shadows = cardShadowsFor(layout);
    const base = fillRegion;
    paintBands(
      ctx,
      layout,
      shadows
        ? (out, x, y, w, rows) => {
            base(out, x, y, w, rows);
            for (const pass of shadows) pass.apply(out, x, y, w, rows);
          }
        : base
    );
    return shadows !== null;
  }

  if (background.backgroundMode !== 'solid' && background.backgroundColorB) {
    // Without ImageData (or with colours we cannot parse) keep the canvas gradient.
    const gradient = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    gradient.addColorStop(0, background.backgroundColorA);
    gradient.addColorStop(1, background.backgroundColorB);
    ctx.fillStyle = gradient;
  } else {
    ctx.fillStyle = background.backgroundColorA;
  }
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  return false;
};

const rgba = (hex: string, alpha: number): string => {
  const rgb = parseHexColor(hex) ?? [0, 0, 0];
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
};

/**
 * Step 2: the window. Two stacked shadows sit under it: a wide, soft ambient one tinted towards
 * the backdrop's deep tone, then a tight contact shadow that seats the edge. When
 * fillFrameBackground already blended them into the backdrop pixels (`painted`), or there is no
 * padding to cast them into, only the window material is filled.
 */
export const drawFrameCardShadow = (
  ctx: Frame2DContext,
  layout: FrameLayout,
  painted = false
): void => {
  const {
    cardX,
    cardY,
    cardWidth,
    cardHeight,
    scaledPadding,
    scaledRadius,
    scaledShadowBlur,
    scaledShadowOffsetY,
    scaledContactBlur,
    scaledContactOffsetY,
    background,
    palette,
  } = layout;
  const layers =
    scaledPadding <= 0 || painted
      ? []
      : [
          {
            color: rgba(background.shadowTint, background.ambientAlpha),
            blur: scaledShadowBlur,
            y: scaledShadowOffsetY,
          },
          {
            color: rgba('#000000', background.contactAlpha),
            blur: scaledContactBlur,
            y: scaledContactOffsetY,
          },
        ];
  ctx.save();
  ctx.fillStyle = palette.surface;
  for (const layer of layers) {
    drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
    ctx.shadowColor = layer.color;
    ctx.shadowBlur = layer.blur;
    ctx.shadowOffsetY = layer.y;
    ctx.fill();
  }
  if (layers.length === 0) {
    drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
    ctx.fill();
  }
  ctx.restore();
};
