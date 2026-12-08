// Painting the Magnify loupe on a canvas. The stage and the export both draw through these
// functions, on the annotation layer's own canvas, so the loupe is identical in both (the
// export's canvas just has more pixels). See MagnifyShape for the order of the steps.
import type Konva from 'konva';
import type { MagnifyShape } from '@/types/annotation';
import {
  getFrameCornerRadius,
  getMagnifyConnector,
  getMagnifySourceRadius,
  getMagnifySourceRect,
  toDeviceRect,
  type MagnifyGeometry,
  type Rect,
} from '../../utils/magnifyGeometry';

/** The loupe's geometry, in stage pixels. */
export type StageMagnify = MagnifyGeometry;

/** Id of the invisible node that drags a loupe's source; the loupe itself has the shape's id. */
export const getMagnifySourceNodeId = (id: string) => `${id}-source`;

/**
 * Where a loupe is right now, in stage pixels. Its loupe and source nodes may be mid-drag or
 * mid-resize, so their live position and scale win over the stored shape.
 */
export const resolveStageMagnify = (
  shape: MagnifyShape,
  layer: Konva.Layer | null,
  displayScale: number
): StageMagnify => {
  const loupe = layer?.findOne(`#${shape.id}`);
  const source = layer?.findOne(`#${getMagnifySourceNodeId(shape.id)}`);
  const scale = loupe ? Math.max(Math.abs(loupe.scaleX()), Math.abs(loupe.scaleY())) : 1;
  return {
    x: loupe ? loupe.x() : shape.x * displayScale,
    y: loupe ? loupe.y() : shape.y * displayScale,
    radius: loupe ? (loupe.width() * scale) / 2 : shape.radius * displayScale,
    sourceX: source ? source.x() : shape.sourceX * displayScale,
    sourceY: source ? source.y() : shape.sourceY * displayScale,
    zoom: shape.zoom,
    frame: shape.frame,
  };
};

/** Pixels of the layer under a loupe's source, copied before anything above the dim is drawn. */
export interface MagnifyCapture {
  canvas: HTMLCanvasElement;
  /** The copied region in stage pixels (whole device pixels, so slightly larger than asked). */
  rect: Rect;
}

const captures = new Map<string, MagnifyCapture>();

export const getMagnifyCapture = (id: string) => captures.get(id);

/**
 * Copies the device pixels of the layer under each loupe's source: highlights and redactions,
 * which are drawn on this layer before the capture. The loupe draws them over its magnified
 * image, so a redacted password stays redacted inside the loupe.
 */
export const captureMagnifySources = (
  context: CanvasRenderingContext2D,
  loupes: { id: string; geometry: StageMagnify }[]
) => {
  const transform = context.getTransform();
  const live = new Set<string>();
  for (const { id, geometry } of loupes) {
    // One device pixel of margin, so smoothing at the source's edge has real neighbours.
    const source = getMagnifySourceRect(geometry);
    const margin = 1 / Math.max(transform.a, 1e-6);
    const device = toDeviceRect(
      {
        x: source.x - margin,
        y: source.y - margin,
        width: source.width + margin * 2,
        height: source.height + margin * 2,
      },
      transform,
      context.canvas
    );
    if (!(device.width > 0 && device.height > 0)) continue;
    const existing = captures.get(id);
    const canvas = existing?.canvas ?? document.createElement('canvas');
    if (canvas.width !== device.width || canvas.height !== device.height) {
      canvas.width = device.width;
      canvas.height = device.height;
    }
    const scratch = canvas.getContext('2d');
    if (!scratch) continue;
    scratch.clearRect(0, 0, canvas.width, canvas.height);
    scratch.drawImage(
      context.canvas,
      device.x,
      device.y,
      device.width,
      device.height,
      0,
      0,
      device.width,
      device.height
    );
    captures.set(id, {
      canvas,
      rect: {
        x: (device.x - transform.e) / transform.a,
        y: (device.y - transform.f) / transform.d,
        width: device.width / transform.a,
        height: device.height / transform.d,
      },
    });
    live.add(id);
  }
  for (const id of [...captures.keys()]) {
    if (!live.has(id)) captures.delete(id);
  }
};

const traceFrame = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  half: number,
  frame: StageMagnify['frame']
) => {
  context.beginPath();
  context.roundRect(x - half, y - half, half * 2, half * 2, getFrameCornerRadius(frame, half));
};

/** Width of the source ring and connector for a border width (all in the same units). */
export const getMagnifyDetailWidth = (borderWidth: number, minimum: number) =>
  Math.max(minimum, borderWidth * 0.5);

export interface PaintMagnifyArgs {
  geometry: StageMagnify;
  /** The working image at full resolution. */
  image: HTMLImageElement;
  /** Image pixels per stage pixel of the source region (1 / displayScale x natural scale). */
  imagePixelsPerStagePixel: number;
  capture: MagnifyCapture | undefined;
  stroke: string;
  /** Border width in stage pixels. */
  strokeWidth: number;
  /** Source ring and connector width in stage pixels. */
  detailWidth: number;
  connector: boolean;
}

/**
 * Paints one loupe in stage coordinates on the layer's context:
 * 1. clip to the frame and draw the source region of the full-resolution image, scaled up;
 * 2. draw the captured layer pixels over it, scaled the same way: first without smoothing, so
 *    every pixel a redaction covered stays fully covered, then smoothed over that for clean
 *    edges;
 * 3. the border, the optional connector and a thin ring around the source.
 */
export const paintMagnify = (context: CanvasRenderingContext2D, args: PaintMagnifyArgs) => {
  const { geometry, image, capture, stroke } = args;
  const { x, y, radius, sourceX, sourceY, frame } = geometry;
  const sourceHalf = getMagnifySourceRadius(geometry);
  if (!(radius > 0) || !(sourceHalf > 0)) return;
  const zoom = radius / sourceHalf;

  context.save();
  try {
    traceFrame(context, x, y, radius, frame);
    context.clip();
    // Off-image parts of the source show as white rather than whatever is under the loupe.
    context.fillStyle = '#ffffff';
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    const k = args.imagePixelsPerStagePixel;
    context.drawImage(
      image,
      (sourceX - sourceHalf) * k,
      (sourceY - sourceHalf) * k,
      sourceHalf * 2 * k,
      sourceHalf * 2 * k,
      x - radius,
      y - radius,
      radius * 2,
      radius * 2
    );
    if (capture) {
      const { rect } = capture;
      const destX = x + (rect.x - sourceX) * zoom;
      const destY = y + (rect.y - sourceY) * zoom;
      const destW = rect.width * zoom;
      const destH = rect.height * zoom;
      context.imageSmoothingEnabled = false;
      context.drawImage(capture.canvas, destX, destY, destW, destH);
      context.imageSmoothingEnabled = true;
      context.drawImage(capture.canvas, destX, destY, destW, destH);
    }
  } finally {
    context.restore();
  }

  context.save();
  try {
    context.strokeStyle = stroke;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    if (args.strokeWidth > 0) {
      context.lineWidth = args.strokeWidth;
      traceFrame(context, x, y, radius, frame);
      context.stroke();
    }
    context.lineWidth = args.detailWidth;
    traceFrame(context, sourceX, sourceY, sourceHalf, frame);
    context.stroke();
    const line = args.connector ? getMagnifyConnector(geometry) : null;
    if (line) {
      context.beginPath();
      context.moveTo(line[0], line[1]);
      context.lineTo(line[2], line[3]);
      context.stroke();
    }
  } finally {
    context.restore();
  }
};
