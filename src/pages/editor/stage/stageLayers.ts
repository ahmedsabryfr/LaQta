// Paint order on the annotation layer:
// 1. highlights: marker ink blended into a copy of the page, so they are part of the image;
// 2. redactions: they hide what is under them, highlights included (a highlight must never
//    show through, or copy pixels over, a redaction);
// 3. the spotlight dim, which covers the image and everything that belongs to it;
// 4. every other annotation, above the dim.
// Hidden shapes are left out of every group: they are not drawn, exported, blended or dimmed.
import type { AnnotationShape, HighlighterShape, SpotlightShape } from '@/types/annotation';

export const isRedactionShape = (shape: AnnotationShape) =>
  shape.type === 'blur' || shape.type === 'cover';

/**
 * The paint group a shape belongs to. Reordering only ever moves a shape within its group: the
 * groups themselves always paint in the fixed order above.
 */
export type PaintGroup = 'highlight' | 'redaction' | 'spotlight' | 'annotation';

export const getPaintGroup = (shape: AnnotationShape): PaintGroup => {
  if (shape.type === 'highlighter') return 'highlight';
  if (isRedactionShape(shape)) return 'redaction';
  if (shape.type === 'spotlight') return 'spotlight';
  return 'annotation';
};

export interface StagePaintOrder {
  /** Every highlight, painted by the one blend overlay at the bottom of the layer. */
  highlights: HighlighterShape[];
  /** Blur, pixelate and cover, painted after highlights and under the dim. */
  redactions: AnnotationShape[];
  /** Every spotlight, for the single shared dim overlay. */
  spotlights: SpotlightShape[];
  /** Everything else (spotlight handles included), painted above the dim. */
  annotations: AnnotationShape[];
}

/** Splits shapes into paint groups, keeping their relative order within each group. */
export const getStagePaintOrder = (shapes: AnnotationShape[]): StagePaintOrder => {
  const highlights: HighlighterShape[] = [];
  const redactions: AnnotationShape[] = [];
  const spotlights: SpotlightShape[] = [];
  const annotations: AnnotationShape[] = [];
  for (const shape of shapes) {
    if (shape.hidden) continue;
    if (shape.type === 'highlighter') {
      highlights.push(shape);
      continue;
    }
    if (isRedactionShape(shape)) {
      redactions.push(shape);
      continue;
    }
    if (shape.type === 'spotlight') spotlights.push(shape);
    annotations.push(shape);
  }
  return { highlights, redactions, spotlights, annotations };
};
