import { describe, expect, it } from 'vitest';
import { computeTileCropBox } from '@/background/capture/scrollbarCrop';

describe('computeTileCropBox', () => {
  it('returns null when there is no gutter', () => {
    expect(
      computeTileCropBox(
        { innerWidth: 1416, innerHeight: 800, clientWidth: 1416, clientHeight: 800 },
        1416,
        800
      )
    ).toBeNull();
  });

  it('crops a vertical scrollbar column at DPR 1', () => {
    expect(
      computeTileCropBox(
        { innerWidth: 1416, innerHeight: 800, clientWidth: 1401, clientHeight: 800 },
        1416,
        800
      )
    ).toEqual({ width: 1401, height: 800, scale: 1 });
  });

  it('crops both gutters at DSF 1.25', () => {
    expect(
      computeTileCropBox(
        { innerWidth: 1000, innerHeight: 800, clientWidth: 985, clientHeight: 785 },
        1250,
        1000
      )
    ).toEqual({ width: 1231, height: 981, scale: 1.25 });
  });

  it('rejects unusable input', () => {
    expect(
      computeTileCropBox(
        { innerWidth: 0, innerHeight: 800, clientWidth: 10, clientHeight: 800 },
        100,
        100
      )
    ).toBeNull();
  });
});
