// Editor-only chrome above the annotations: the marquee being dragged and the dashed box around
// a multi-selection. It lives on its own non-listening layer, which export never renders.
import { Layer, Rect } from 'react-konva';
import type { Bounds } from '../utils/shapeBounds';

const SELECTION_COLOR = '#6366f1';
/** Room between the selected shapes and the box around them, in stage pixels. */
const BOX_PADDING = 6;

interface SelectionOverlayProps {
  /** The marquee, in stage pixels. */
  marqueeRect: Bounds | null;
  /** The union of the selected shapes, in stage pixels. */
  selectionBox: Bounds | null;
}

const SelectionOverlay = ({ marqueeRect, selectionBox }: SelectionOverlayProps) => (
  <Layer listening={false}>
    {selectionBox && (
      <Rect
        x={selectionBox.x - BOX_PADDING}
        y={selectionBox.y - BOX_PADDING}
        width={selectionBox.width + BOX_PADDING * 2}
        height={selectionBox.height + BOX_PADDING * 2}
        stroke={SELECTION_COLOR}
        strokeWidth={1}
        dash={[6, 4]}
        cornerRadius={4}
      />
    )}
    {marqueeRect && (
      <Rect
        x={marqueeRect.x}
        y={marqueeRect.y}
        width={marqueeRect.width}
        height={marqueeRect.height}
        fill="rgba(99, 102, 241, 0.08)"
        stroke={SELECTION_COLOR}
        strokeWidth={1}
        dash={[4, 4]}
      />
    )}
  </Layer>
);

export default SelectionOverlay;
