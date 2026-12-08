// Typed map from annotation shape type to the element that renders it on the stage.
import type { ReactElement } from 'react';
import type { AnnotationShape } from '@/types/annotation';
import type { ShapeRenderContext } from './shapes/types';
import ArrowShape from './shapes/ArrowShape';
import BlurShape from './shapes/BlurShape';
import CalloutShape from './shapes/CalloutShape';
import CircleShape from './shapes/CircleShape';
import CoverShape from './shapes/CoverShape';
import HighlighterShape from './shapes/HighlighterShape';
import LineShape from './shapes/LineShape';
import MagnifyShape from './shapes/MagnifyShape';
import PenShape from './shapes/PenShape';
import RectShape from './shapes/RectShape';
import SpotlightShape from './shapes/SpotlightShape';
import TextShape from './shapes/TextShape';

interface ShapeRenderArgs<TShape extends AnnotationShape> {
  shape: TShape;
  isSelected: boolean;
  image: HTMLImageElement;
  context: ShapeRenderContext;
}

type ShapeRenderer<TShape extends AnnotationShape> = (
  args: ShapeRenderArgs<TShape>
) => ReactElement;

type ShapeRendererMap = {
  [K in AnnotationShape['type']]: ShapeRenderer<Extract<AnnotationShape, { type: K }>>;
};

// Adding a shape type without an entry here is a compile error.
const SHAPE_RENDERERS: ShapeRendererMap = {
  rect: ({ shape, isSelected, context }) => (
    <RectShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  circle: ({ shape, isSelected, context }) => (
    <CircleShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  arrow: ({ shape, isSelected, context }) => (
    <ArrowShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  text: ({ shape, isSelected, context }) => (
    <TextShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  pen: ({ shape, isSelected, context }) => (
    <PenShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  highlighter: ({ shape, isSelected, context }) => (
    <HighlighterShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  // Blur takes the source image and only a subset of the stage context.
  blur: ({ shape, isSelected, image, context }) => (
    <BlurShape
      key={shape.id}
      image={image}
      shape={shape}
      displayScale={context.displayScale}
      isSelected={isSelected}
      tool={context.tool}
      setCursor={context.setCursor}
      onSelectShape={context.onSelectShape}
      onShapeDragMove={context.onShapeDragMove}
      onShapeDragEnd={context.onShapeDragEnd}
      onShapeTransformEnd={context.onShapeTransformEnd}
    />
  ),
  cover: ({ shape, isSelected, context }) => (
    <CoverShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  // The shared dim overlay for all spotlights is rendered separately by the stage.
  spotlight: ({ shape, isSelected, context }) => (
    <SpotlightShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  callout: ({ shape, isSelected, context }) => (
    <CalloutShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  line: ({ shape, isSelected, context }) => (
    <LineShape key={shape.id} shape={shape} isSelected={isSelected} {...context} />
  ),
  // The loupe also takes the source image: it shows the source region at full resolution.
  magnify: ({ shape, isSelected, image, context }) => (
    <MagnifyShape key={shape.id} shape={shape} image={image} isSelected={isSelected} {...context} />
  ),
};

export const renderShape = (
  shape: AnnotationShape,
  isSelected: boolean,
  image: HTMLImageElement,
  context: ShapeRenderContext
): ReactElement => {
  // TypeScript cannot correlate shape.type with its renderer across the union; the map type guarantees it.
  const render = SHAPE_RENDERERS[shape.type] as ShapeRenderer<AnnotationShape>;
  return render({ shape, isSelected, image, context });
};
