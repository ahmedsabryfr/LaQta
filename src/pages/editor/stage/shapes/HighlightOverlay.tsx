// Paints every highlight as a marker blended into the image. Konva layers are separate canvases
// and the export draws only the annotation layer over a copy of the image, so a blend mode set
// on a shape would mix with an empty layer. Instead this overlay, the first thing on the
// annotation layer, copies the image under the highlights and blends the marker into that copy
// itself. The result is opaque image pixels, identical on screen and in the export.
import type Konva from 'konva';
import type { Context } from 'konva/lib/Context';
import { Shape } from 'react-konva';
import type { HighlighterShape } from '@/types/annotation';
import { getDarkMarkerColor } from '../../utils/textBand';

interface HighlightOverlayProps {
  highlights: HighlighterShape[];
  image: HTMLImageElement;
  displayScale: number;
  imageWidth: number;
  imageHeight: number;
}

type Geometry =
  | { kind: 'rect'; x: number; y: number; width: number; height: number; radius: number }
  | { kind: 'stroke'; points: number[]; width: number };

interface MarkerGroup {
  blend: GlobalCompositeOperation;
  color: string;
  geometries: Geometry[];
}

/** Reused offscreen canvases, one per marker colour being drawn. */
const scratchCanvases: HTMLCanvasElement[] = [];

const getScratch = (index: number, width: number, height: number) => {
  let canvas = scratchCanvases[index];
  if (!canvas) {
    canvas = document.createElement('canvas');
    scratchCanvases[index] = canvas;
  }
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  return canvas;
};

/**
 * Where a highlight is right now, in stage pixels. Its hit node may be mid-drag or mid-resize,
 * so the node's live position and scale win over the stored shape.
 */
const resolveGeometry = (
  shape: HighlighterShape,
  layer: Konva.Layer | null,
  displayScale: number
): Geometry | null => {
  const node = layer?.findOne(`#${shape.id}`);
  if (shape.mode === 'freehand') {
    const points = shape.points ?? [];
    if (points.length < 2) return null;
    const dx = node?.x() ?? 0;
    const dy = node?.y() ?? 0;
    return {
      kind: 'stroke',
      points: points.map((value, index) => value * displayScale + (index % 2 === 0 ? dx : dy)),
      width: (shape.strokeWidth ?? 18) * displayScale,
    };
  }
  const x = node ? node.x() : (shape.x ?? 0) * displayScale;
  const y = node ? node.y() : (shape.y ?? 0) * displayScale;
  const width = node ? node.width() * node.scaleX() : (shape.width ?? 0) * displayScale;
  const height = node ? node.height() * node.scaleY() : (shape.height ?? 0) * displayScale;
  if (!(width > 0) || !(height > 0)) return null;
  return {
    kind: 'rect',
    x,
    y,
    width,
    height,
    radius: Math.min(height * 0.18, width / 2, 6 * displayScale),
  };
};

const getBounds = (geometries: Geometry[]) => {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const geometry of geometries) {
    if (geometry.kind === 'rect') {
      left = Math.min(left, geometry.x);
      top = Math.min(top, geometry.y);
      right = Math.max(right, geometry.x + geometry.width);
      bottom = Math.max(bottom, geometry.y + geometry.height);
    } else {
      const half = geometry.width / 2;
      for (let i = 0; i < geometry.points.length; i += 2) {
        left = Math.min(left, geometry.points[i] - half);
        right = Math.max(right, geometry.points[i] + half);
        top = Math.min(top, geometry.points[i + 1] - half);
        bottom = Math.max(bottom, geometry.points[i + 1] + half);
      }
    }
  }
  return { left, top, right, bottom };
};

/**
 * Draws one colour's highlights. The bands go into a single path filled once, so where two
 * overlap their soft (antialiased) edges are covered once, not twice.
 */
const paintGeometries = (context: CanvasRenderingContext2D, geometries: Geometry[]) => {
  context.beginPath();
  let hasRects = false;
  for (const geometry of geometries) {
    if (geometry.kind !== 'rect') continue;
    context.roundRect(geometry.x, geometry.y, geometry.width, geometry.height, geometry.radius);
    hasRects = true;
  }
  if (hasRects) context.fill('nonzero');
  for (const geometry of geometries) {
    if (geometry.kind === 'stroke') traceStroke(context, geometry);
  }
};

const traceStroke = (
  context: CanvasRenderingContext2D,
  geometry: Extract<Geometry, { kind: 'stroke' }>
) => {
  const { points } = geometry;
  context.beginPath();
  context.moveTo(points[0], points[1]);
  if (points.length === 2) context.lineTo(points[0] + 0.01, points[1]);
  for (let i = 2; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
  // Flat ends, like a chisel marker; round joins so turns don't spike.
  context.lineCap = 'butt';
  context.lineJoin = 'round';
  context.lineWidth = geometry.width;
  context.stroke();
};

/**
 * The blend itself, on the layer's own canvas. Each marker colour is drawn opaque into its own
 * canvas first, so its overlapping strokes merge instead of darkening. Then:
 * 1. every colour's strokes are drawn as a mask (only their coverage matters),
 * 2. the image is drawn into the mask ('source-in'), leaving a copy of the image under them,
 * 3. each colour is blended onto that copy: multiply darkens the paper and keeps dark text
 *    dark; lighten (dark UIs) tints the dark background and keeps light text light.
 * The overlay is the layer's first node, so the mask steps see an empty canvas.
 */
export const drawHighlights = (
  context: CanvasRenderingContext2D,
  groups: MarkerGroup[],
  image: CanvasImageSource,
  imageStageWidth: number,
  imageStageHeight: number
) => {
  const transform = context.getTransform();
  const canvasWidth = context.canvas.width;
  const canvasHeight = context.canvas.height;
  const painted: { canvas: HTMLCanvasElement; x: number; y: number; blend: string }[] = [];

  groups.forEach((group, index) => {
    const bounds = getBounds(group.geometries);
    // Device-pixel box of this colour's strokes, clamped to the canvas.
    const x = Math.max(0, Math.floor(bounds.left * transform.a + transform.e) - 1);
    const y = Math.max(0, Math.floor(bounds.top * transform.d + transform.f) - 1);
    const right = Math.min(canvasWidth, Math.ceil(bounds.right * transform.a + transform.e) + 1);
    const bottom = Math.min(canvasHeight, Math.ceil(bounds.bottom * transform.d + transform.f) + 1);
    if (!(right > x && bottom > y)) return;
    const canvas = getScratch(index, right - x, bottom - y);
    const scratch = canvas.getContext('2d');
    if (!scratch) return;
    scratch.setTransform(1, 0, 0, 1, 0, 0);
    scratch.clearRect(0, 0, canvas.width, canvas.height);
    scratch.setTransform(
      transform.a,
      transform.b,
      transform.c,
      transform.d,
      transform.e - x,
      transform.f - y
    );
    scratch.fillStyle = group.color;
    scratch.strokeStyle = group.color;
    paintGeometries(scratch, group.geometries);
    painted.push({ canvas, x, y, blend: group.blend });
  });
  if (!painted.length) return;

  context.save();
  try {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = 'source-over';
    painted.forEach((item) => context.drawImage(item.canvas, item.x, item.y));

    context.globalCompositeOperation = 'source-in';
    context.setTransform(transform);
    context.drawImage(image, 0, 0, imageStageWidth, imageStageHeight);

    context.setTransform(1, 0, 0, 1, 0, 0);
    painted.forEach((item) => {
      context.globalCompositeOperation = item.blend as GlobalCompositeOperation;
      context.drawImage(item.canvas, item.x, item.y);
    });
  } finally {
    context.restore();
  }
};

const HighlightOverlay = ({
  highlights,
  image,
  displayScale,
  imageWidth,
  imageHeight,
}: HighlightOverlayProps) => {
  if (!highlights.length) return null;

  return (
    <Shape
      listening={false}
      sceneFunc={(context: Context, node: Konva.Shape) => {
        const layer = node.getLayer();
        const groups = new Map<string, MarkerGroup>();
        for (const shape of highlights) {
          const geometry = resolveGeometry(shape, layer, displayScale);
          if (!geometry) continue;
          const isDark = shape.blend === 'lighten';
          const color = isDark ? getDarkMarkerColor(shape.color) : shape.color;
          const key = `${shape.blend}|${color}`;
          const group = groups.get(key) ?? {
            blend: isDark ? 'lighten' : 'multiply',
            color,
            geometries: [],
          };
          group.geometries.push(geometry);
          groups.set(key, group);
        }
        const native = (context as unknown as { _context: CanvasRenderingContext2D })._context;
        drawHighlights(
          native,
          [...groups.values()],
          image,
          imageWidth * displayScale,
          imageHeight * displayScale
        );
      }}
    />
  );
};

export default HighlightOverlay;
