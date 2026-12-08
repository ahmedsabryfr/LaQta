// Konva transformer that resizes/rotates the selected shape; the app attaches nodes to it.
import type { MutableRefObject } from 'react';
import type Konva from 'konva';
import { Transformer } from 'react-konva';

interface SelectionTransformerProps {
  transformerRef: MutableRefObject<Konva.Transformer | null>;
  canRotate?: boolean;
  keepRatio?: boolean;
  enabledAnchors?: string[];
}

const SelectionTransformer = ({
  transformerRef,
  canRotate,
  keepRatio,
  enabledAnchors,
}: SelectionTransformerProps) => (
  <Transformer
    ref={transformerRef}
    rotateEnabled={canRotate}
    keepRatio={keepRatio}
    enabledAnchors={enabledAnchors || ['top-left', 'top-right', 'bottom-left', 'bottom-right']}
  />
);

export default SelectionTransformer;
