import type { MultiImageCompositionSettings, MultiImageItem } from '@/types/annotation';
import { canvasToBlob, loadImageFromUrl } from './imageSources';
import { computeMultiImageLayout, type Rect } from './multiImageLayouts';

const resetCanvas = (canvas: HTMLCanvasElement) => {
  canvas.width = 0;
  canvas.height = 0;
};

const roundedRect = (ctx: CanvasRenderingContext2D, rect: Rect, radius: number) => {
  const safeRadius = Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2));
  ctx.beginPath();
  ctx.moveTo(rect.x + safeRadius, rect.y);
  ctx.lineTo(rect.x + rect.width - safeRadius, rect.y);
  ctx.quadraticCurveTo(rect.x + rect.width, rect.y, rect.x + rect.width, rect.y + safeRadius);
  ctx.lineTo(rect.x + rect.width, rect.y + rect.height - safeRadius);
  ctx.quadraticCurveTo(
    rect.x + rect.width,
    rect.y + rect.height,
    rect.x + rect.width - safeRadius,
    rect.y + rect.height
  );
  ctx.lineTo(rect.x + safeRadius, rect.y + rect.height);
  ctx.quadraticCurveTo(rect.x, rect.y + rect.height, rect.x, rect.y + rect.height - safeRadius);
  ctx.lineTo(rect.x, rect.y + safeRadius);
  ctx.quadraticCurveTo(rect.x, rect.y, rect.x + safeRadius, rect.y);
  ctx.closePath();
};

const drawNumberBadge = (
  ctx: CanvasRenderingContext2D,
  cardRect: Rect,
  number: number,
  scale: number
) => {
  const size = Math.max(34 * scale, 24);
  const x = cardRect.x + 16 * scale;
  const y = cardRect.y + 16 * scale;

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
  ctx.shadowBlur = 14 * scale;
  ctx.shadowOffsetY = 5 * scale;
  roundedRect(ctx, { x, y, width: size, height: size }, size / 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(14 * scale, 11)}px Poppins, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), x + size / 2, y + size / 2 + 0.5);
  ctx.restore();
};

export const composeMultiImage = async ({
  items,
  settings,
  mime = 'image/png',
}: {
  items: MultiImageItem[];
  settings: MultiImageCompositionSettings;
  mime?: string;
}) => {
  const layout = computeMultiImageLayout(items, settings);
  const imageById = new Map<string, HTMLImageElement>();

  await Promise.all(
    items.map(async (item) => {
      imageById.set(item.id, await loadImageFromUrl(item.objectUrl));
    })
  );

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    resetCanvas(canvas);
    throw new Error('Failed to create multi-image composition context');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = settings.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let index = 0; index < layout.items.length; index += 1) {
    const layoutItem = layout.items[index];
    const image = imageById.get(layoutItem.item.id);
    if (!image) continue;

    ctx.save();
    if (settings.cardShadow) {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 24 * layout.scale;
      ctx.shadowOffsetY = 10 * layout.scale;
    }
    ctx.fillStyle = '#ffffff';
    roundedRect(ctx, layoutItem.cardRect, settings.cardRadius * layout.scale);
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundedRect(ctx, layoutItem.cardRect, settings.cardRadius * layout.scale);
    ctx.clip();
    ctx.drawImage(
      image,
      layoutItem.imageRect.x,
      layoutItem.imageRect.y,
      layoutItem.imageRect.width,
      layoutItem.imageRect.height
    );
    ctx.restore();

    if (settings.numberingEnabled) {
      drawNumberBadge(ctx, layoutItem.cardRect, index + 1, layout.scale);
    }
  }

  try {
    const blob = await canvasToBlob(canvas, mime, 0.95);
    return {
      blob,
      width: canvas.width,
      height: canvas.height,
      renderScale: layout.scale,
      desiredRenderScale: layout.desiredScale,
      maxSafeRenderScale: layout.maxSafeScale,
      maxDimensionRenderScale: layout.maxDimensionScale,
      wasDownscaledForPixelLimit: layout.wasDownscaledForPixelLimit,
      wasDownscaledForDimensionLimit: layout.wasDownscaledForDimensionLimit,
      wasDownscaled: layout.wasDownscaled,
    };
  } finally {
    resetCanvas(canvas);
  }
};
