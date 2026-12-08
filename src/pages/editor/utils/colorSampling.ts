export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export const rgbaToHex = (r: number, g: number, b: number, a: number): string => {
  const toHex = (n: number) => {
    const hex = Math.round(n).toString(16);
    return hex.length === 1 ? `0${hex}` : hex;
  };
  if (a < 255) {
    return `#${toHex(r)}${toHex(g)}${toHex(b)}${toHex(a)}`;
  }
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const getSampleBounds = (
  x: number,
  y: number,
  imageWidth: number,
  imageHeight: number,
  neighborhoodSize: number
) => {
  const half = Math.floor(neighborhoodSize / 2);
  const minX = clamp(x - half, 0, imageWidth - 1);
  const minY = clamp(y - half, 0, imageHeight - 1);
  const maxX = clamp(x + half, 0, imageWidth - 1);
  const maxY = clamp(y + half, 0, imageHeight - 1);
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  return { minX, minY, width, height };
};
