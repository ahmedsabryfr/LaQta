// Step (callout) numbering, derived from the shapes so undo, redo and deletes roll it back.
import type { AnnotationShape } from '@/types/annotation';

/** One more than the highest step number on the canvas, or 1 when there are none. */
export const getNextStepNumber = (shapes: readonly AnnotationShape[]): number => {
  let highest = 0;
  for (const shape of shapes) {
    if (shape.type === 'callout' && Number.isFinite(shape.number)) {
      highest = Math.max(highest, Math.floor(shape.number));
    }
  }
  return highest + 1;
};

/**
 * The number the next step gets: a number typed into the toolbar wins once, otherwise the
 * derived next number.
 */
export const resolveNextStepNumber = (
  override: number | null,
  shapes: readonly AnnotationShape[]
): number => (override !== null && override >= 1 ? override : getNextStepNumber(shapes));

/**
 * The steps in sequence order: back to front in the stack (shape array order). That is the order
 * they were placed in until someone reorders them in the Layers panel, so dragging steps in
 * Layers is how to change the sequence before renumbering.
 */
export const getStepsInOrder = (shapes: readonly AnnotationShape[]) =>
  shapes.filter(
    (shape): shape is Extract<AnnotationShape, { type: 'callout' }> => shape.type === 'callout'
  );

/** The lowest number a renumber can start from, and the highest. */
export const STEP_NUMBER_MIN = 1;
export const STEP_NUMBER_MAX = 999;

const clampStart = (start: number) =>
  Number.isFinite(start)
    ? Math.min(STEP_NUMBER_MAX, Math.max(STEP_NUMBER_MIN, Math.round(start)))
    : STEP_NUMBER_MIN;

/**
 * Numbers every step in sequence order (see getStepsInOrder) from `start` up, closing gaps and
 * repeats. Returns the same array when every step already has its number, so a no-op renumber
 * adds no undo step.
 */
export const renumberSteps = (
  shapes: readonly AnnotationShape[],
  start: number = STEP_NUMBER_MIN
): AnnotationShape[] => {
  let next = clampStart(start);
  let changed = false;
  const result = shapes.map((shape) => {
    if (shape.type !== 'callout') return shape;
    const number = Math.min(STEP_NUMBER_MAX, next);
    next += 1;
    if (shape.number === number) return shape;
    changed = true;
    return { ...shape, number };
  });
  return changed ? result : (shapes as AnnotationShape[]);
};

/** The number the first step has, in sequence order; 1 when there are no steps. */
export const getFirstStepNumber = (shapes: readonly AnnotationShape[]): number => {
  const first = getStepsInOrder(shapes)[0];
  return first && Number.isFinite(first.number) ? clampStart(first.number) : STEP_NUMBER_MIN;
};

/** True when the steps already run start, start+1, ... in sequence order. */
export const areStepsInSequence = (shapes: readonly AnnotationShape[], start?: number): boolean =>
  renumberSteps(shapes, start ?? getFirstStepNumber(shapes)) === shapes;

export interface ConnectorBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The line from a step badge to its label: from the badge's edge toward the nearest point of
 * the label's box, ending a small gap short of the box. Null when the badge touches the box.
 */
export const getStepConnector = (
  center: { x: number; y: number },
  radius: number,
  box: ConnectorBox,
  gap = 0
): [number, number, number, number] | null => {
  const nearestX = Math.min(Math.max(center.x, box.x), box.x + box.width);
  const nearestY = Math.min(Math.max(center.y, box.y), box.y + box.height);
  const dx = nearestX - center.x;
  const dy = nearestY - center.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= radius + gap) return null;
  const ux = dx / distance;
  const uy = dy / distance;
  return [center.x + ux * radius, center.y + uy * radius, nearestX - ux * gap, nearestY - uy * gap];
};

/** The labels attached to the given steps. */
export const getStepLabelIds = (
  shapes: readonly AnnotationShape[],
  stepIds: ReadonlySet<string>
): string[] =>
  shapes
    .filter((shape) => shape.type === 'text' && !!shape.stepId && stepIds.has(shape.stepId))
    .map((shape) => shape.id);
