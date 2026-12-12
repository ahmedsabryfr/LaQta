// Copies the layer's pixels under every loupe's source. It sits right after the redactions and
// before the spotlight dim, so the copy holds the highlights and redactions (the parts of the
// layer that belong to the image) and nothing drawn above them. The loupes paint it later.
import type Konva from 'konva';
import type { Context } from 'konva/lib/Context';
import { Shape } from 'react-konva';
import type { MagnifyShape } from '@/types/annotation';
import { captureMagnifySources, resolveStageMagnify } from './magnifyPaint';

interface MagnifyCaptureProps {
  magnifiers: MagnifyShape[];
  displayScale: number;
}

const MagnifyCapture = ({ magnifiers, displayScale }: MagnifyCaptureProps) => {
  if (!magnifiers.length) return null;
  return (
    <Shape
      listening={false}
      sceneFunc={(context: Context, node: Konva.Shape) => {
        const layer = node.getLayer();
        const native = (context as unknown as { _context: CanvasRenderingContext2D })._context;
        captureMagnifySources(
          native,
          magnifiers.map((shape) => ({
            id: shape.id,
            geometry: resolveStageMagnify(shape, layer, displayScale),
          }))
        );
      }}
    />
  );
};

export default MagnifyCapture;
