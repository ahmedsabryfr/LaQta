import { describe, expect, it } from 'vitest';
import type { AnnotationShape } from '@/types/annotation';
import {
  DRAG_THRESHOLD_PX,
  constrainToSquare,
  isPastDragThreshold,
  isTooSmallToKeep,
  snapToAngle,
} from '@/pages/editor/utils/drawGeometry';
import { isTypingInto } from '@/pages/editor/hooks/useKeyboardShortcuts';

describe('isPastDragThreshold', () => {
  const start = { x: 100, y: 100 };

  it('treats a press that barely moves as a click', () => {
    expect(isPastDragThreshold(start, start)).toBe(false);
    expect(isPastDragThreshold(start, { x: 102, y: 102 })).toBe(false);
  });

  it('treats a move of the threshold or more as a drag, in any direction', () => {
    expect(isPastDragThreshold(start, { x: 100 + DRAG_THRESHOLD_PX, y: 100 })).toBe(true);
    expect(isPastDragThreshold(start, { x: 100, y: 100 - DRAG_THRESHOLD_PX })).toBe(true);
    expect(isPastDragThreshold(start, { x: 97, y: 97 })).toBe(true);
  });
});

describe('isTypingInto', () => {
  const element = (tagName: string, isContentEditable = false) =>
    ({ tagName, isContentEditable }) as unknown as Element;

  it('recognises every element that takes typed text', () => {
    expect(isTypingInto(element('INPUT'))).toBe(true);
    expect(isTypingInto(element('TEXTAREA'))).toBe(true);
    expect(isTypingInto(element('SELECT'))).toBe(true);
    expect(isTypingInto(element('DIV', true))).toBe(true);
  });

  it('lets shortcuts through everywhere else', () => {
    expect(isTypingInto(element('BODY'))).toBe(false);
    expect(isTypingInto(element('CANVAS'))).toBe(false);
    expect(isTypingInto(null)).toBe(false);
    expect(isTypingInto(undefined)).toBe(false);
  });
});

describe('isTooSmallToKeep', () => {
  const box = (type: 'rect' | 'cover' | 'spotlight' | 'blur', width: number, height: number) =>
    ({ id: type, type, x: 0, y: 0, width, height }) as AnnotationShape;

  it('discards boxes under 4 x 4 screen pixels, for every box tool', () => {
    for (const type of ['rect', 'cover', 'spotlight', 'blur'] as const) {
      expect(isTooSmallToKeep(box(type, 1, 1), 1)).toBe(true);
      expect(isTooSmallToKeep(box(type, 3.9, 200), 1)).toBe(true);
      expect(isTooSmallToKeep(box(type, 200, 3), 1)).toBe(true);
      expect(isTooSmallToKeep(box(type, 4, 4), 1)).toBe(false);
    }
  });

  it('measures in screen pixels, so zoom and display scale count', () => {
    // 6 image pixels shown at half size are 3 screen pixels.
    expect(isTooSmallToKeep(box('rect', 6, 6), 0.5)).toBe(true);
    // 2 image pixels zoomed 3x are 6 screen pixels.
    expect(isTooSmallToKeep(box('rect', 2, 2), 3)).toBe(false);
  });

  it('checks box highlights but not freehand strokes', () => {
    const highlight = (mode: 'box' | 'freehand') =>
      ({
        id: 'h',
        type: 'highlighter',
        mode,
        x: 0,
        y: 0,
        width: 2,
        height: 2,
        points: [0, 0],
      }) as AnnotationShape;
    expect(isTooSmallToKeep(highlight('box'), 1)).toBe(true);
    expect(isTooSmallToKeep(highlight('freehand'), 1)).toBe(false);
  });

  it('discards circles under 4 pixels across and arrows under 4 pixels long', () => {
    const circle = (radius: number) =>
      ({ id: 'c', type: 'circle', x: 0, y: 0, radius }) as AnnotationShape;
    const arrow = (points: number[]) => ({ id: 'a', type: 'arrow', points }) as AnnotationShape;
    expect(isTooSmallToKeep(circle(1.5), 1)).toBe(true);
    expect(isTooSmallToKeep(circle(2), 1)).toBe(false);
    expect(isTooSmallToKeep(arrow([10, 10, 12, 12]), 1)).toBe(true);
    expect(isTooSmallToKeep(arrow([10, 10, 10, 14]), 1)).toBe(false);
  });

  it('keeps click tools and freehand strokes', () => {
    const pen = { id: 'p', type: 'pen', points: [0, 0] } as AnnotationShape;
    const callout = { id: 'n', type: 'callout', x: 0, y: 0, number: 1 } as AnnotationShape;
    expect(isTooSmallToKeep(pen, 1)).toBe(false);
    expect(isTooSmallToKeep(callout, 1)).toBe(false);
  });
});

describe('constrainToSquare', () => {
  it('squares on the longer side, in the drag direction', () => {
    expect(constrainToSquare({ x: 10, y: 10 }, { x: 110, y: 40 })).toEqual({ x: 110, y: 110 });
    expect(constrainToSquare({ x: 10, y: 10 }, { x: -20, y: 70 })).toEqual({ x: -50, y: 70 });
    expect(constrainToSquare({ x: 10, y: 10 }, { x: 0, y: -90 })).toEqual({ x: -90, y: -90 });
  });
});

describe('snapToAngle', () => {
  const start = { x: 0, y: 0 };

  it('turns the arrow to the nearest 45 degrees and keeps its length', () => {
    expect(snapToAngle(start, { x: 100, y: 10 })).toEqual({ x: Math.hypot(100, 10), y: 0 });
    const diagonal = snapToAngle(start, { x: 100, y: 80 });
    expect(diagonal.x).toBeCloseTo(diagonal.y, 9);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(Math.hypot(100, 80), 9);
    expect(snapToAngle(start, { x: -5, y: -100 })).toEqual({ x: 0, y: -Math.hypot(5, 100) });
  });

  it('leaves a zero-length arrow alone', () => {
    expect(snapToAngle(start, start)).toEqual(start);
  });
});
