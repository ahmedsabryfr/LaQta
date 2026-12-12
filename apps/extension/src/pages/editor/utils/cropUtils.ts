import type { AnnotationShape, CropAspect, CropRect, ImageSize } from '@/types/annotation';
import { getMagnifySourceRect, getMagnifyTargetRect } from './magnifyGeometry';

export const MIN_CROP_SIZE = 16;

const clampValue = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const rectIntersects = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

const rectIntersection = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
) => {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const width = right - left;
  const height = bottom - top;
  if (width < 1 || height < 1) return null;
  return { x: left, y: top, width, height };
};

const clampPointToBounds = (x: number, y: number, width: number, height: number) => ({
  x: clampValue(x, 0, width),
  y: clampValue(y, 0, height),
});

const getPointsBounds = (points: number[]) => {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i];
    const y = points[i + 1];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};

const hasRenderablePoints = (points: number[]) => {
  if (points.length < 4) return false;
  const bounds = getPointsBounds(points);
  if (!bounds) return false;
  return bounds.width >= 1 || bounds.height >= 1;
};

/**
 * Rounds each edge of a crop rect to the nearest whole image pixel, so the crop copies pixels
 * one to one and never resamples. Keeps at least one pixel on each axis and stays inside the
 * image when its size is known.
 */
export const snapCropRect = (rect: CropRect, imageSize: ImageSize): CropRect => {
  const maxRight = imageSize.width > 0 ? Math.floor(imageSize.width) : Number.POSITIVE_INFINITY;
  const maxBottom = imageSize.height > 0 ? Math.floor(imageSize.height) : Number.POSITIVE_INFINITY;
  let left = Math.max(0, Math.round(rect.x));
  let top = Math.max(0, Math.round(rect.y));
  let right = Math.min(maxRight, Math.round(rect.x + rect.width));
  let bottom = Math.min(maxBottom, Math.round(rect.y + rect.height));
  if (right - left < 1) {
    right = Math.min(maxRight, left + 1);
    left = right - 1;
  }
  if (bottom - top < 1) {
    bottom = Math.min(maxBottom, top + 1);
    top = bottom - 1;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
};

const clampRectInsideImage = (rect: CropRect, imageSize: ImageSize) => {
  const minWidth = Math.min(MIN_CROP_SIZE, imageSize.width || MIN_CROP_SIZE);
  const minHeight = Math.min(MIN_CROP_SIZE, imageSize.height || MIN_CROP_SIZE);

  let width = clampValue(rect.width, minWidth, imageSize.width);
  let height = clampValue(rect.height, minHeight, imageSize.height);
  const x = clampValue(rect.x, 0, Math.max(0, imageSize.width - width));
  const y = clampValue(rect.y, 0, Math.max(0, imageSize.height - height));

  width = Math.min(width, imageSize.width - x);
  height = Math.min(height, imageSize.height - y);

  return snapCropRect({ x, y, width, height }, imageSize);
};

export const getAspectRatioValue = (aspect: CropAspect, imageSize: ImageSize) => {
  if (aspect === '1:1') return 1;
  if (aspect === '16:9') return 16 / 9;
  if (aspect === 'original') {
    if (!imageSize.width || !imageSize.height) return null;
    return imageSize.width / imageSize.height;
  }
  return null;
};

export const createCropRectFromPoints = (
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  aspectRatio: number | null,
  imageSize: ImageSize
) => {
  let dx = currentX - startX;
  let dy = currentY - startY;

  if (aspectRatio) {
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (absDx === 0 && absDy === 0) {
      dx = aspectRatio;
      dy = 1;
    } else if (absDy === 0 || absDx / absDy > aspectRatio) {
      dy = (dy === 0 ? 1 : Math.sign(dy)) * (absDx / aspectRatio);
    } else {
      dx = (dx === 0 ? 1 : Math.sign(dx)) * (absDy * aspectRatio);
    }
  }

  const x = Math.min(startX, startX + dx);
  const y = Math.min(startY, startY + dy);
  const width = Math.max(1, Math.abs(dx));
  const height = Math.max(1, Math.abs(dy));
  return clampRectInsideImage({ x, y, width, height }, imageSize);
};

export const moveCropRect = (
  rect: CropRect,
  deltaX: number,
  deltaY: number,
  imageSize: ImageSize
) => {
  const x = clampValue(rect.x + deltaX, 0, Math.max(0, imageSize.width - rect.width));
  const y = clampValue(rect.y + deltaY, 0, Math.max(0, imageSize.height - rect.height));
  // Move by whole pixels so the size never changes while dragging.
  return { ...rect, x: Math.round(x), y: Math.round(y) };
};

export type CropHandle = 'nw' | 'ne' | 'sw' | 'se';

export const getCropHandleAtPoint = (
  rect: CropRect,
  pointX: number,
  pointY: number,
  threshold: number
): CropHandle | null => {
  const handles: Array<{ id: CropHandle; x: number; y: number }> = [
    { id: 'nw', x: rect.x, y: rect.y },
    { id: 'ne', x: rect.x + rect.width, y: rect.y },
    { id: 'sw', x: rect.x, y: rect.y + rect.height },
    { id: 'se', x: rect.x + rect.width, y: rect.y + rect.height },
  ];

  for (const handle of handles) {
    if (Math.abs(handle.x - pointX) <= threshold && Math.abs(handle.y - pointY) <= threshold) {
      return handle.id;
    }
  }
  return null;
};

export const isPointInCropRect = (rect: CropRect, pointX: number, pointY: number) =>
  pointX >= rect.x &&
  pointX <= rect.x + rect.width &&
  pointY >= rect.y &&
  pointY <= rect.y + rect.height;

export const resizeCropRect = (
  startRect: CropRect,
  handle: CropHandle,
  pointX: number,
  pointY: number,
  aspectRatio: number | null,
  imageSize: ImageSize
) => {
  const anchorMap = {
    nw: { x: startRect.x + startRect.width, y: startRect.y + startRect.height },
    ne: { x: startRect.x, y: startRect.y + startRect.height },
    sw: { x: startRect.x + startRect.width, y: startRect.y },
    se: { x: startRect.x, y: startRect.y },
  };

  const anchor = anchorMap[handle];
  return createCropRectFromPoints(anchor.x, anchor.y, pointX, pointY, aspectRatio, imageSize);
};

export const normalizeCropRect = (rect: CropRect, imageSize: ImageSize) =>
  clampRectInsideImage(rect, imageSize);

export const reflowCropRectToAspect = (
  rect: CropRect,
  aspectRatio: number,
  imageSize: ImageSize
): CropRect => {
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    return normalizeCropRect(rect, imageSize);
  }
  if (imageSize.width <= 0 || imageSize.height <= 0) {
    return rect;
  }

  const imageWidth = imageSize.width;
  const imageHeight = imageSize.height;
  const area = Math.max(1, rect.width * rect.height);
  let width = Math.sqrt(area * aspectRatio);
  let height = width / aspectRatio;

  const minWidth = Math.min(MIN_CROP_SIZE, imageWidth);
  const minHeight = Math.min(MIN_CROP_SIZE, imageHeight);
  width = Math.max(width, minWidth, minHeight * aspectRatio);
  height = width / aspectRatio;
  if (height < minHeight) {
    height = minHeight;
    width = height * aspectRatio;
  }

  const downscale = Math.min(1, imageWidth / width, imageHeight / height);
  width = Math.max(1, width * downscale);
  height = Math.max(1, height * downscale);

  // Whole pixels: round one side and derive the other from it, which keeps the ratio closer
  // than rounding both sides on their own.
  height = Math.max(1, Math.min(Math.floor(imageHeight), Math.round(height)));
  width = Math.round(height * aspectRatio);
  if (width > imageWidth) {
    width = Math.floor(imageWidth);
    height = Math.max(1, Math.min(Math.floor(imageHeight), Math.round(width / aspectRatio)));
  }
  width = Math.max(1, width);

  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const x = Math.round(clampValue(centerX - width / 2, 0, Math.max(0, imageWidth - width)));
  const y = Math.round(clampValue(centerY - height / 2, 0, Math.max(0, imageHeight - height)));

  return { x, y, width, height };
};

const clampShapeRect = (
  shapeRect: { x: number; y: number; width: number; height: number },
  cropRect: CropRect
) => {
  const intersection = rectIntersection(shapeRect, cropRect);
  if (!intersection) return null;
  return {
    x: intersection.x - cropRect.x,
    y: intersection.y - cropRect.y,
    width: intersection.width,
    height: intersection.height,
  };
};

export const cropAndRebaseShapes = (
  shapes: AnnotationShape[],
  cropRect: CropRect
): AnnotationShape[] => {
  const sourceBounds = {
    x: cropRect.x,
    y: cropRect.y,
    width: cropRect.width,
    height: cropRect.height,
  };
  const targetBounds = { x: 0, y: 0, width: cropRect.width, height: cropRect.height };
  const nextShapes: AnnotationShape[] = [];

  shapes.forEach((shape) => {
    if (shape.type === 'rect' || shape.type === 'cover' || shape.type === 'spotlight') {
      const clamped = clampShapeRect(shape, cropRect);
      if (!clamped) return;
      nextShapes.push({ ...shape, ...clamped } as AnnotationShape);
      return;
    }

    if (shape.type === 'blur') {
      const clamped = clampShapeRect(shape, cropRect);
      if (!clamped) return;
      nextShapes.push({ ...shape, ...clamped } as AnnotationShape);
      return;
    }

    if (shape.type === 'highlighter' && shape.mode !== 'freehand') {
      const rectShape = {
        x: shape.x ?? 0,
        y: shape.y ?? 0,
        width: shape.width ?? 1,
        height: shape.height ?? 1,
      };
      const clamped = clampShapeRect(rectShape, cropRect);
      if (!clamped) return;
      nextShapes.push({ ...shape, ...clamped } as AnnotationShape);
      return;
    }

    if (shape.type === 'circle') {
      const radius = Math.max(1, shape.radius);
      const radiusY = Math.max(1, shape.radiusY ?? shape.radius);
      const circleBounds = {
        x: shape.x - radius,
        y: shape.y - radiusY,
        width: radius * 2,
        height: radiusY * 2,
      };
      if (!rectIntersects(circleBounds, sourceBounds)) return;
      const nextX = clampValue(shape.x - cropRect.x, 0, cropRect.width);
      const nextY = clampValue(shape.y - cropRect.y, 0, cropRect.height);
      nextShapes.push({ ...shape, x: nextX, y: nextY } as AnnotationShape);
      return;
    }

    if (shape.type === 'callout') {
      const radius = Math.max(1, shape.radius);
      const calloutBounds = {
        x: shape.x - radius,
        y: shape.y - radius,
        width: radius * 2,
        height: radius * 2,
      };
      if (!rectIntersects(calloutBounds, sourceBounds)) return;
      const nextX = clampValue(shape.x - cropRect.x, 0, cropRect.width);
      const nextY = clampValue(shape.y - cropRect.y, 0, cropRect.height);
      nextShapes.push({ ...shape, x: nextX, y: nextY } as AnnotationShape);
      return;
    }

    if (shape.type === 'magnify') {
      // The loupe and its source move together. A magnifier whose source or loupe is cropped
      // away entirely would show nothing, so it goes.
      if (
        !rectIntersects(getMagnifySourceRect(shape), sourceBounds) ||
        !rectIntersects(getMagnifyTargetRect(shape), sourceBounds)
      ) {
        return;
      }
      nextShapes.push({
        ...shape,
        x: shape.x - cropRect.x,
        y: shape.y - cropRect.y,
        sourceX: shape.sourceX - cropRect.x,
        sourceY: shape.sourceY - cropRect.y,
      });
      return;
    }

    if (shape.type === 'text') {
      const hasBox =
        typeof shape.width === 'number' &&
        typeof shape.height === 'number' &&
        shape.width > 0 &&
        shape.height > 0;

      if (hasBox) {
        const textRect = {
          x: shape.x,
          y: shape.y,
          width: shape.width as number,
          height: shape.height as number,
        };
        const intersection = rectIntersection(textRect, sourceBounds);
        if (!intersection) return;
        nextShapes.push({
          ...shape,
          x: intersection.x - cropRect.x,
          y: intersection.y - cropRect.y,
          width: intersection.width,
          height: intersection.height,
        } as AnnotationShape);
        return;
      }

      if (
        shape.x < cropRect.x ||
        shape.x > cropRect.x + cropRect.width ||
        shape.y < cropRect.y ||
        shape.y > cropRect.y + cropRect.height
      ) {
        return;
      }
      nextShapes.push({
        ...shape,
        x: shape.x - cropRect.x,
        y: shape.y - cropRect.y,
      } as AnnotationShape);
      return;
    }

    if (
      shape.type === 'arrow' ||
      shape.type === 'line' ||
      shape.type === 'pen' ||
      (shape.type === 'highlighter' && shape.points?.length)
    ) {
      const sourcePoints = shape.type === 'highlighter' ? shape.points || [] : shape.points;
      const translatedPoints = sourcePoints.map(
        (value, index) => value - (index % 2 === 0 ? cropRect.x : cropRect.y)
      );
      const translatedBounds = getPointsBounds(translatedPoints);
      if (!translatedBounds || !rectIntersects(translatedBounds, targetBounds)) {
        return;
      }

      const clampedPoints: number[] = [];
      for (let i = 0; i < translatedPoints.length; i += 2) {
        const clamped = clampPointToBounds(
          translatedPoints[i],
          translatedPoints[i + 1],
          cropRect.width,
          cropRect.height
        );
        clampedPoints.push(clamped.x, clamped.y);
      }

      if (!hasRenderablePoints(clampedPoints)) {
        return;
      }

      if (shape.type === 'arrow') {
        const controlPoint = shape.controlPoint
          ? clampPointToBounds(
              shape.controlPoint.x - cropRect.x,
              shape.controlPoint.y - cropRect.y,
              cropRect.width,
              cropRect.height
            )
          : null;
        nextShapes.push({ ...shape, points: clampedPoints, controlPoint } as AnnotationShape);
        return;
      }

      nextShapes.push({ ...shape, points: clampedPoints } as AnnotationShape);
      return;
    }
  });

  return nextShapes;
};
