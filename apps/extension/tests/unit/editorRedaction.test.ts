import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REDACTION_STRENGTH,
  forceOpaque,
  getBlurSampleBox,
  getRedactionPixelBox,
  getRedactionStrength,
  pixelateInto,
  snapRedactionBox,
} from '@/pages/editor/utils/redaction';

describe('snapRedactionBox', () => {
  it('grows a drawn box outward to whole pixels, so it covers every pixel it touches', () => {
    expect(snapRedactionBox({ x: 164.55, y: 411.86, width: 664.0, height: 24.96 })).toEqual({
      x: 164,
      y: 411,
      width: 665,
      height: 26,
    });
  });

  it('does not grow a box whose edges are on the grid but for float noise', () => {
    expect(
      snapRedactionBox({ x: 164.9999999, y: 412.0000001, width: 665.0000002, height: 24.9999998 })
    ).toEqual({ x: 165, y: 412, width: 665, height: 25 });
  });

  it('keeps whole-pixel boxes as they are and never returns less than 1 px', () => {
    const box = { x: 10, y: 20, width: 30, height: 40 };
    expect(snapRedactionBox(box)).toEqual(box);
    expect(snapRedactionBox({ x: 7.3, y: 2.2, width: 0, height: 0 })).toEqual({
      x: 7,
      y: 2,
      width: 1,
      height: 1,
    });
  });

  it('matches the box the renderer redacts, so nothing outside the stored box changes', () => {
    const stored = snapRedactionBox({ x: 164.55, y: 475.65, width: 359.03, height: 23.57 });
    expect(getRedactionPixelBox(stored, 1440, 900)).toEqual(stored);
  });
});

describe('getRedactionPixelBox', () => {
  it('grows a fractional box outward to whole pixels', () => {
    expect(getRedactionPixelBox({ x: 10.4, y: 5.6, width: 320.9, height: 24 }, 1440, 900)).toEqual({
      x: 10,
      y: 5,
      width: 322,
      height: 25,
    });
  });

  it('clips to the image and drops boxes entirely outside it', () => {
    expect(getRedactionPixelBox({ x: -5, y: 890, width: 20, height: 40 }, 1440, 900)).toEqual({
      x: 0,
      y: 890,
      width: 15,
      height: 10,
    });
    expect(getRedactionPixelBox({ x: 2000, y: 0, width: 20, height: 20 }, 1440, 900)).toBeNull();
  });
});

describe('getRedactionStrength', () => {
  it('floors the blur radius at 0.6 of the short side', () => {
    expect(getRedactionStrength(8, 320, 24).blurRadius).toBeCloseTo(14.4);
    expect(getRedactionStrength(8, 24, 320).blurRadius).toBeCloseTo(14.4);
  });

  it('keeps a stronger stored radius', () => {
    expect(getRedactionStrength(40, 320, 24).blurRadius).toBe(40);
  });

  it('floors the pixel block at half the height of a line-shaped box only', () => {
    expect(getRedactionStrength(8, 320, 24).blockSize).toBe(12);
    // A square box keeps the chosen block size.
    expect(getRedactionStrength(8, 300, 300).blockSize).toBe(4);
  });

  it('uses the default strength for shapes saved without one', () => {
    expect(getRedactionStrength(undefined, 1000, 1000).blockSize).toBe(
      DEFAULT_REDACTION_STRENGTH / 2
    );
  });
});

describe('getBlurSampleBox', () => {
  it('samples two radii beyond the box, clipped to the image', () => {
    expect(getBlurSampleBox({ x: 100, y: 100, width: 50, height: 20 }, 10, 1440, 900)).toEqual({
      x: 80,
      y: 80,
      width: 90,
      height: 60,
    });
    expect(getBlurSampleBox({ x: 5, y: 880, width: 50, height: 20 }, 10, 1440, 900)).toEqual({
      x: 0,
      y: 860,
      width: 75,
      height: 40,
    });
  });
});

describe('forceOpaque', () => {
  it('sets every alpha to 255 and leaves colour alone', () => {
    const data = new Uint8ClampedArray([10, 20, 30, 103, 40, 50, 60, 212]);
    forceOpaque(data);
    expect([...data]).toEqual([10, 20, 30, 255, 40, 50, 60, 255]);
  });
});

describe('pixelateInto', () => {
  it('averages blocks and writes opaque pixels', () => {
    // 2x2 source: black, white / white, black (all with partial alpha)
    const source = new Uint8ClampedArray([
      0, 0, 0, 100, 255, 255, 255, 100, 255, 255, 255, 100, 0, 0, 0, 100,
    ]);
    const out = new Uint8ClampedArray(2 * 2 * 4);
    pixelateInto(source, 2, 2, out, 2, 2, 2);
    for (let index = 0; index < out.length; index += 4) {
      expect(out[index]).toBe(128);
      expect(out[index + 3]).toBe(255);
    }
  });

  it('averages a block cut by the box edge over its full source extent', () => {
    // 4x1 source sampled for a 3x1 box with block 4: the 4th pixel still counts.
    const source = new Uint8ClampedArray([
      0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255,
    ]);
    const out = new Uint8ClampedArray(3 * 4);
    pixelateInto(source, 4, 1, out, 3, 1, 4);
    expect(out[0]).toBe(64);
    expect(out[8]).toBe(64);
  });
});
