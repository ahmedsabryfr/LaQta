import { describe, expect, it } from 'vitest';
import {
  CANVAS_PADDING,
  ZOOM_FIT,
  canShowOneToOne,
  getContentSize,
  getOneToOneScale,
  getScrollForAnchor,
  getStageOffset,
  getZoomAnchor,
  getZoomBounds,
  getZoomShortcut,
  resolveDisplayScale,
  stepZoomScale,
  toZoomPercent,
  wheelZoomScale,
} from '@/pages/editor/utils/zoomMath';
import { MAX_CANVAS_SIDE, MAX_WORKING_CANVAS_PIXELS } from '@/shared/canvasLimits';

const screenshot = { width: 2880, height: 1800 };

describe('zoom percentage', () => {
  it('reads 100% at one image pixel per device pixel', () => {
    expect(getOneToOneScale(2)).toBe(0.5);
    expect(toZoomPercent(0.5, 2)).toBe(100);
    expect(toZoomPercent(1, 1)).toBe(100);
    expect(toZoomPercent(0.25, 2)).toBe(50);
  });

  it('treats a missing or broken device pixel ratio as 1', () => {
    expect(getOneToOneScale(0)).toBe(1);
    expect(getOneToOneScale(Number.NaN)).toBe(1);
  });
});

describe('getZoomBounds', () => {
  it('allows up to 800% for a small image', () => {
    const bounds = getZoomBounds({ width: 400, height: 300 }, 1, 1);
    expect(bounds.max).toBe(8);
    expect(bounds.min).toBe(0.1);
  });

  it('keeps the zoomed stage inside the canvas memory budget', () => {
    const bounds = getZoomBounds(screenshot, 0.4, 2);
    const deviceWidth = screenshot.width * bounds.max * 2;
    const deviceHeight = screenshot.height * bounds.max * 2;
    expect(deviceWidth * deviceHeight).toBeLessThanOrEqual(MAX_WORKING_CANVAS_PIXELS + 1);
    expect(canShowOneToOne(bounds, 2)).toBe(true);
  });

  it('keeps each side under the browser canvas limit for a long capture', () => {
    const tall = { width: 2880, height: 40_000 };
    const bounds = getZoomBounds(tall, 0.02, 2);
    expect(tall.height * bounds.max * 2).toBeLessThanOrEqual(MAX_CANVAS_SIDE + 1e-6);
    expect(canShowOneToOne(bounds, 2)).toBe(false);
  });

  it('never caps below the fit scale', () => {
    const bounds = getZoomBounds({ width: 100_000, height: 100_000 }, 0.01, 1);
    expect(bounds.max).toBeGreaterThanOrEqual(0.01);
    expect(bounds.min).toBeLessThanOrEqual(0.01);
  });
});

describe('resolveDisplayScale', () => {
  const bounds = { min: 0.05, max: 4 };

  it('follows the fit scale in fit mode', () => {
    expect(resolveDisplayScale(ZOOM_FIT, 0.42, bounds)).toBe(0.42);
  });

  it('clamps a fixed scale into the bounds', () => {
    expect(resolveDisplayScale({ mode: 'scale', scale: 10 }, 0.42, bounds)).toBe(4);
    expect(resolveDisplayScale({ mode: 'scale', scale: 0.01 }, 0.42, bounds)).toBe(0.05);
  });
});

describe('stepZoomScale', () => {
  const bounds = { min: 0.05, max: 4 };

  it('steps through the levels relative to 1:1', () => {
    // 0.21 CSS px per image px at 2x is 42%: the next levels are 50% and 33%.
    expect(stepZoomScale(0.21, 1, 2, bounds)).toBeCloseTo(0.25);
    expect(stepZoomScale(0.21, -1, 2, bounds)).toBeCloseTo(0.165);
  });

  it('moves off a level instead of landing on it again', () => {
    expect(stepZoomScale(0.5, 1, 2, bounds)).toBeCloseTo(0.75);
    expect(stepZoomScale(0.5, -1, 2, bounds)).toBeCloseTo(0.375);
  });

  it('stops at the bounds', () => {
    expect(stepZoomScale(3.9, 1, 1, bounds)).toBe(4);
    expect(stepZoomScale(4, 1, 1, bounds)).toBe(4);
    expect(stepZoomScale(0.06, -1, 1, bounds)).toBe(0.05);
  });
});

describe('wheelZoomScale', () => {
  const bounds = { min: 0.1, max: 2 };

  it('zooms in for a negative delta and out for a positive one', () => {
    expect(wheelZoomScale(1, -100, bounds)).toBeCloseTo(1.1);
    expect(wheelZoomScale(1, 100, bounds)).toBeCloseTo(1 / 1.1);
    expect(wheelZoomScale(1.95, -100, bounds)).toBe(2);
  });
});

describe('stage placement', () => {
  it('centres a small stage on whole pixels', () => {
    expect(getStageOffset(301, 1000)).toBe(349);
    expect(Number.isInteger(getStageOffset(300.5, 999))).toBe(true);
  });

  it('pins an overflowing stage after the padding', () => {
    expect(getStageOffset(2000, 1000)).toBe(CANVAS_PADDING);
    expect(getContentSize(2000, 1000)).toBe(2000 + CANVAS_PADDING * 2);
    expect(getContentSize(200, 1000)).toBe(1000);
  });
});

describe('zoom anchoring', () => {
  it('keeps the image point under the pointer when zooming', () => {
    const offset = { x: CANVAS_PADDING, y: CANVAS_PADDING };
    const anchor = getZoomAnchor({ x: 300, y: 200 }, { left: 500, top: 100 }, offset, 0.5);
    expect(anchor.imageX).toBeCloseTo((500 + 300 - CANVAS_PADDING) / 0.5);
    const scroll = getScrollForAnchor(anchor, 1, offset);
    // The same image point, at the new scale, lands back under the pointer.
    expect(anchor.imageX * 1 + offset.x - scroll.left).toBeCloseTo(300, 0);
    expect(anchor.imageY * 1 + offset.y - scroll.top).toBeCloseTo(200, 0);
  });

  it('never asks for a negative scroll', () => {
    const anchor = getZoomAnchor({ x: 10, y: 10 }, { left: 0, top: 0 }, { x: 300, y: 300 }, 1);
    expect(getScrollForAnchor(anchor, 0.5, { x: 0, y: 0 })).toEqual({ left: 0, top: 0 });
  });
});

describe('getZoomShortcut', () => {
  it('maps Ctrl/Cmd + plus, minus and zero', () => {
    expect(getZoomShortcut({ key: '=', code: 'Equal', ctrlKey: true })).toBe('in');
    expect(getZoomShortcut({ key: '+', code: 'Equal', ctrlKey: true, shiftKey: true })).toBe('in');
    expect(getZoomShortcut({ key: '-', code: 'Minus', metaKey: true })).toBe('out');
    expect(getZoomShortcut({ key: '0', code: 'Digit0', ctrlKey: true })).toBe('actual');
    expect(getZoomShortcut({ key: '+', code: 'NumpadAdd', ctrlKey: true })).toBe('in');
  });

  it('maps Shift + 1 to fit and Shift + 0 to 1:1 on any layout', () => {
    expect(getZoomShortcut({ key: '!', code: 'Digit1', shiftKey: true })).toBe('fit');
    expect(getZoomShortcut({ key: ')', code: 'Digit0', shiftKey: true })).toBe('actual');
  });

  it('leaves Ctrl + 1 to Chrome and ignores bare digits and Alt', () => {
    expect(getZoomShortcut({ key: '1', code: 'Digit1', ctrlKey: true })).toBeNull();
    expect(getZoomShortcut({ key: '1', code: 'Digit1' })).toBeNull();
    expect(getZoomShortcut({ key: '0', code: 'Digit0' })).toBeNull();
    expect(getZoomShortcut({ key: '=', code: 'Equal', ctrlKey: true, altKey: true })).toBeNull();
  });
});
