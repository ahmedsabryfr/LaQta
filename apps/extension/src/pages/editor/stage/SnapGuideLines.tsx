// Dashed alignment guides shown while dragging a shape near other shapes or the image edges.
import { Line } from 'react-konva';
import type { SnapGuide } from '@/types/annotation';

interface SnapGuideLinesProps {
  snapGuides: SnapGuide[];
  stageWidth: number;
  stageHeight: number;
}

const SnapGuideLines = ({ snapGuides, stageWidth, stageHeight }: SnapGuideLinesProps) => (
  <>
    {snapGuides.map((guide, index) => (
      <Line
        key={`guide-${index}`}
        points={
          guide.orientation === 'vertical'
            ? [guide.position, 0, guide.position, stageHeight]
            : [0, guide.position, stageWidth, guide.position]
        }
        stroke="#94a3b8"
        strokeWidth={1}
        dash={[4, 4]}
        listening={false}
      />
    ))}
  </>
);

export default SnapGuideLines;
