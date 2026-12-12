// Crop tool overlay: dims everything outside the draft rect and draws its outline and corner handles.
import { Circle, Rect } from 'react-konva';
import type { CropRect } from '@/types/annotation';

interface CropOverlayProps {
  cropDraft: CropRect;
  displayScale: number;
  stageWidth: number;
  stageHeight: number;
}

const CropOverlay = ({ cropDraft, displayScale, stageWidth, stageHeight }: CropOverlayProps) => (
  <>
    <Rect
      x={0}
      y={0}
      width={stageWidth}
      height={cropDraft.y * displayScale}
      fill="rgba(15, 23, 42, 0.45)"
      listening={false}
    />
    <Rect
      x={0}
      y={(cropDraft.y + cropDraft.height) * displayScale}
      width={stageWidth}
      height={Math.max(0, stageHeight - (cropDraft.y + cropDraft.height) * displayScale)}
      fill="rgba(15, 23, 42, 0.45)"
      listening={false}
    />
    <Rect
      x={0}
      y={cropDraft.y * displayScale}
      width={cropDraft.x * displayScale}
      height={cropDraft.height * displayScale}
      fill="rgba(15, 23, 42, 0.45)"
      listening={false}
    />
    <Rect
      x={(cropDraft.x + cropDraft.width) * displayScale}
      y={cropDraft.y * displayScale}
      width={Math.max(0, stageWidth - (cropDraft.x + cropDraft.width) * displayScale)}
      height={cropDraft.height * displayScale}
      fill="rgba(15, 23, 42, 0.45)"
      listening={false}
    />
    <Rect
      x={cropDraft.x * displayScale}
      y={cropDraft.y * displayScale}
      width={cropDraft.width * displayScale}
      height={cropDraft.height * displayScale}
      stroke="#38bdf8"
      strokeWidth={2}
      dash={[8, 4]}
      listening={false}
    />
    {[
      { x: cropDraft.x, y: cropDraft.y },
      { x: cropDraft.x + cropDraft.width, y: cropDraft.y },
      { x: cropDraft.x, y: cropDraft.y + cropDraft.height },
      { x: cropDraft.x + cropDraft.width, y: cropDraft.y + cropDraft.height },
    ].map((handle, index) => (
      <Circle
        key={`crop-handle-${index}`}
        x={handle.x * displayScale}
        y={handle.y * displayScale}
        radius={5}
        fill="#38bdf8"
        stroke="#ffffff"
        strokeWidth={2}
        listening={false}
      />
    ))}
  </>
);

export default CropOverlay;
