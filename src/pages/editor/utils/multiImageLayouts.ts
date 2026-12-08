import type { MultiImageCompositionSettings, MultiImageItem } from '@/types/annotation';
import { MAX_COMPOSED_IMAGE_DIMENSION, MAX_COMPOSED_IMAGE_PIXELS } from '@/shared/canvasLimits';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MultiImageLayoutItem {
  item: MultiImageItem;
  cardRect: Rect;
  imageRect: Rect;
}

export interface MultiImageLayoutResult {
  canvasWidth: number;
  canvasHeight: number;
  items: MultiImageLayoutItem[];
  /**
   * Physical pixels rendered for each logical layout pixel. The layout itself
   * always remains in the target-width coordinate system.
   */
  scale: number;
  desiredScale: number;
  maxSafeScale: number;
  maxDimensionScale: number;
  wasDownscaledForPixelLimit: boolean;
  wasDownscaledForDimensionLimit: boolean;
  wasDownscaled: boolean;
}

export interface MultiImageRenderScale {
  desiredScale: number;
  maxSafeScale: number;
  maxDimensionScale: number;
  scale: number;
  wasDownscaledForPixelLimit: boolean;
  wasDownscaledForDimensionLimit: boolean;
  wasDownscaled: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const fitContain = (sourceWidth: number, sourceHeight: number, target: Rect): Rect => {
  const scale = Math.min(target.width / sourceWidth, target.height / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;

  return {
    x: target.x + (target.width - width) / 2,
    y: target.y + (target.height - height) / 2,
    width,
    height,
  };
};

const getColumnCount = (itemCount: number, settings: MultiImageCompositionSettings) => {
  if (settings.layout === 'vertical-stack') return 1;
  if (settings.layout === 'grid-2') return 2;
  if (settings.layout === 'before-after') return itemCount === 2 ? 2 : 1;
  if (settings.layout === 'hero') return 2;
  if (itemCount <= 1) return 1;
  if (itemCount <= 4) return 2;
  return 3;
};

const getCardHeight = (
  item: MultiImageItem,
  cardWidth: number,
  settings: MultiImageCompositionSettings
) => {
  if (settings.layout === 'vertical-stack') {
    const naturalHeight = cardWidth * (item.height / Math.max(1, item.width));
    return clamp(naturalHeight, 360, 1200);
  }

  if (settings.layout === 'hero') {
    return clamp(cardWidth * (item.height / Math.max(1, item.width)), 320, 900);
  }

  return Math.round(cardWidth * 0.72);
};

/**
 * Selects one physical render scale for a logical board. A single scale keeps
 * all board geometry and later annotation coordinates proportional, while the
 * largest source-density requirement prevents a high-resolution image from
 * being reduced merely because it shares a board with smaller images.
 */
export const calculateMultiImageRenderScale = (
  logicalCanvasWidth: number,
  logicalCanvasHeight: number,
  items: MultiImageLayoutItem[]
): MultiImageRenderScale => {
  const desiredScale = Math.max(
    1,
    ...items.map(({ item, imageRect }) =>
      Math.max(
        item.width / Math.max(1, imageRect.width),
        item.height / Math.max(1, imageRect.height)
      )
    )
  );
  const logicalPixels = logicalCanvasWidth * logicalCanvasHeight;
  const maxSafeScale = Math.sqrt(MAX_COMPOSED_IMAGE_PIXELS / Math.max(1, logicalPixels));
  const maxDimensionScale = Math.min(
    MAX_COMPOSED_IMAGE_DIMENSION / Math.max(1, logicalCanvasWidth),
    MAX_COMPOSED_IMAGE_DIMENSION / Math.max(1, logicalCanvasHeight)
  );
  const scale = Math.min(desiredScale, maxSafeScale, maxDimensionScale);

  return {
    desiredScale,
    maxSafeScale,
    maxDimensionScale,
    scale,
    wasDownscaledForPixelLimit: maxSafeScale < desiredScale,
    wasDownscaledForDimensionLimit: maxDimensionScale < desiredScale,
    wasDownscaled: scale < desiredScale,
  };
};

export const computeMultiImageLayout = (
  items: MultiImageItem[],
  settings: MultiImageCompositionSettings
): MultiImageLayoutResult => {
  const safeTargetWidth = Math.max(640, settings.targetWidth);
  const padding = settings.padding;
  const gap = settings.gap;
  const usableWidth = safeTargetWidth - padding * 2;
  const layoutItems: MultiImageLayoutItem[] = [];

  let cursorY = padding;

  if (settings.layout === 'hero' && items.length > 1) {
    const hero = items[0];
    const heroRect = {
      x: padding,
      y: cursorY,
      width: usableWidth,
      height: getCardHeight(hero, usableWidth, settings),
    };
    layoutItems.push({
      item: hero,
      cardRect: heroRect,
      imageRect: fitContain(hero.width, hero.height, heroRect),
    });
    cursorY += heroRect.height + gap;

    const supporting = items.slice(1);
    const columns = 2;
    const cardWidth = (usableWidth - gap) / columns;
    for (let index = 0; index < supporting.length; index += 1) {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const item = supporting[index];
      const cardRect = {
        x: padding + column * (cardWidth + gap),
        y: cursorY + row * (Math.round(cardWidth * 0.72) + gap),
        width: cardWidth,
        height: Math.round(cardWidth * 0.72),
      };
      layoutItems.push({
        item,
        cardRect,
        imageRect: fitContain(item.width, item.height, cardRect),
      });
    }

    const rows = Math.ceil(supporting.length / columns);
    cursorY += rows * Math.round(cardWidth * 0.72) + Math.max(0, rows - 1) * gap;
  } else {
    const columns = getColumnCount(items.length, settings);
    const cardWidth = (usableWidth - gap * (columns - 1)) / columns;
    const rowHeights: number[] = [];

    for (let index = 0; index < items.length; index += 1) {
      const row = Math.floor(index / columns);
      const item = items[index];
      rowHeights[row] = Math.max(rowHeights[row] || 0, getCardHeight(item, cardWidth, settings));
    }

    const rowY: number[] = [];
    for (let row = 0; row < rowHeights.length; row += 1) {
      rowY[row] = row === 0 ? padding : rowY[row - 1] + rowHeights[row - 1] + gap;
    }

    for (let index = 0; index < items.length; index += 1) {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const item = items[index];
      const cardRect = {
        x: padding + column * (cardWidth + gap),
        y: rowY[row],
        width: cardWidth,
        height: rowHeights[row],
      };
      layoutItems.push({
        item,
        cardRect,
        imageRect: fitContain(item.width, item.height, cardRect),
      });
    }

    cursorY = rowHeights.length
      ? rowY[rowHeights.length - 1] + rowHeights[rowHeights.length - 1]
      : padding;
  }

  const rawHeight = Math.ceil(cursorY + padding);
  const renderScale = calculateMultiImageRenderScale(safeTargetWidth, rawHeight, layoutItems);
  const { scale } = renderScale;

  const scaleRect = (rect: Rect): Rect => ({
    x: rect.x * scale,
    y: rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  });

  return {
    // Flooring keeps the 40 MP ceiling strict even when a fractional scale is
    // rounded to integer canvas dimensions.
    canvasWidth: Math.max(1, Math.floor(safeTargetWidth * scale)),
    canvasHeight: Math.max(1, Math.floor(rawHeight * scale)),
    items: layoutItems.map((item) => ({
      ...item,
      cardRect: scaleRect(item.cardRect),
      imageRect: scaleRect(item.imageRect),
    })),
    scale,
    desiredScale: renderScale.desiredScale,
    maxSafeScale: renderScale.maxSafeScale,
    maxDimensionScale: renderScale.maxDimensionScale,
    wasDownscaledForPixelLimit: renderScale.wasDownscaledForPixelLimit,
    wasDownscaledForDimensionLimit: renderScale.wasDownscaledForDimensionLimit,
    wasDownscaled: renderScale.wasDownscaled,
  };
};
