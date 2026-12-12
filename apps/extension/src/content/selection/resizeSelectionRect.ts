import type { Rect } from '@/types/common';

export const HANDLE_POSITIONS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type HandlePosition = (typeof HANDLE_POSITIONS)[number];

export const MIN_SELECTION_SIZE = 20;

interface ResizeSelectionRectOptions {
  startRect: Rect;
  handlePosition: HandlePosition;
  deltaX: number;
  deltaY: number;
  preserveAspectRatio?: boolean;
  resizeFromCenter?: boolean;
  minSize?: number;
}

interface BoxEdges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const clampMin = (value: number, min: number): number => Math.max(min, value);

const toRect = ({ left, right, top, bottom }: BoxEdges): Rect => ({
  x: left,
  y: top,
  width: right - left,
  height: bottom - top,
});

const clampToDocument = (edges: BoxEdges, minSize: number): BoxEdges => {
  let { left, right, top, bottom } = edges;

  if (left < 0) {
    left = 0;
    right = Math.max(right, left + minSize);
  }

  if (top < 0) {
    top = 0;
    bottom = Math.max(bottom, top + minSize);
  }

  if (right - left < minSize) {
    right = left + minSize;
  }

  if (bottom - top < minSize) {
    bottom = top + minSize;
  }

  return { left, right, top, bottom };
};

export const resizeSelectionRect = ({
  startRect,
  handlePosition,
  deltaX,
  deltaY,
  preserveAspectRatio = false,
  resizeFromCenter = false,
  minSize = MIN_SELECTION_SIZE,
}: ResizeSelectionRectOptions): Rect => {
  const left = startRect.x;
  const top = startRect.y;
  const right = startRect.x + startRect.width;
  const bottom = startRect.y + startRect.height;
  const centerX = startRect.x + startRect.width / 2;
  const centerY = startRect.y + startRect.height / 2;
  const ratio = startRect.width / startRect.height;

  const affectsHorizontal = handlePosition.includes('e') || handlePosition.includes('w');
  const affectsVertical = handlePosition.includes('n') || handlePosition.includes('s');
  const isCornerHandle = affectsHorizontal && affectsVertical;

  if (preserveAspectRatio && isCornerHandle) {
    const signedWidth = handlePosition.includes('e')
      ? startRect.width + deltaX
      : startRect.width - deltaX;
    const signedHeight = handlePosition.includes('s')
      ? startRect.height + deltaY
      : startRect.height - deltaY;

    const widthCandidate = clampMin(signedWidth, minSize);
    const heightCandidate = clampMin(signedHeight, minSize);

    const widthScale = Math.abs(widthCandidate - startRect.width) / Math.max(startRect.width, 1);
    const heightScale =
      Math.abs(heightCandidate - startRect.height) / Math.max(startRect.height, 1);
    const widthDrives = widthScale >= heightScale;

    let nextWidth = widthDrives ? widthCandidate : heightCandidate * ratio;
    let nextHeight = widthDrives ? nextWidth / ratio : heightCandidate;

    if (nextWidth < minSize) {
      nextWidth = minSize;
      nextHeight = clampMin(nextWidth / ratio, minSize);
    }
    if (nextHeight < minSize) {
      nextHeight = minSize;
      nextWidth = clampMin(nextHeight * ratio, minSize);
    }

    if (resizeFromCenter) {
      return toRect(
        clampToDocument(
          {
            left: centerX - nextWidth / 2,
            right: centerX + nextWidth / 2,
            top: centerY - nextHeight / 2,
            bottom: centerY + nextHeight / 2,
          },
          minSize
        )
      );
    }

    return toRect(
      clampToDocument(
        {
          left: handlePosition.includes('w') ? right - nextWidth : left,
          right: handlePosition.includes('e') ? left + nextWidth : right,
          top: handlePosition.includes('n') ? bottom - nextHeight : top,
          bottom: handlePosition.includes('s') ? top + nextHeight : bottom,
        },
        minSize
      )
    );
  }

  if (resizeFromCenter) {
    const horizontalDelta = handlePosition.includes('e')
      ? deltaX
      : handlePosition.includes('w')
        ? -deltaX
        : 0;
    const verticalDelta = handlePosition.includes('s')
      ? deltaY
      : handlePosition.includes('n')
        ? -deltaY
        : 0;

    const halfWidth = affectsHorizontal
      ? clampMin(startRect.width / 2 + horizontalDelta, minSize / 2)
      : startRect.width / 2;
    const halfHeight = affectsVertical
      ? clampMin(startRect.height / 2 + verticalDelta, minSize / 2)
      : startRect.height / 2;

    return toRect(
      clampToDocument(
        {
          left: centerX - halfWidth,
          right: centerX + halfWidth,
          top: centerY - halfHeight,
          bottom: centerY + halfHeight,
        },
        minSize
      )
    );
  }

  const nextEdges: BoxEdges = {
    left,
    right,
    top,
    bottom,
  };

  if (handlePosition.includes('e')) {
    nextEdges.right = Math.max(left + minSize, right + deltaX);
  }
  if (handlePosition.includes('w')) {
    nextEdges.left = Math.min(right - minSize, left + deltaX);
  }
  if (handlePosition.includes('s')) {
    nextEdges.bottom = Math.max(top + minSize, bottom + deltaY);
  }
  if (handlePosition.includes('n')) {
    nextEdges.top = Math.min(bottom - minSize, top + deltaY);
  }

  return toRect(clampToDocument(nextEdges, minSize));
};
