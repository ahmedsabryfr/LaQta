// Picks the curved or sketched arrow renderer for an arrow shape.
import type { ArrowShape as ArrowShapeData } from '@/types/annotation';
import CurvedArrowShape from './CurvedArrowShape';
import SketchedArrowShape from './SketchedArrowShape';
import type { ShapeRendererProps } from './types';

const ArrowShape = (props: ShapeRendererProps<ArrowShapeData>) =>
  props.shape.arrowStyle === 'sketched' ? (
    <SketchedArrowShape {...props} />
  ) : (
    <CurvedArrowShape {...props} />
  );

export default ArrowShape;
