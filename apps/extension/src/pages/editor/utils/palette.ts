// The saved palette: brand colours the user keeps next to the presets in every colour field.
// Stored with the editor settings; pure so it can be tested without the store.

/** How many colours the palette holds. */
export const PALETTE_MAX = 12;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** A colour the palette can keep (#rrggbb), lower-cased; null for anything else. */
export const normalizePaletteColor = (value: unknown): string | null =>
  typeof value === 'string' && HEX_COLOR.test(value.trim()) ? value.trim().toLowerCase() : null;

/** Reads a stored palette: valid colours only, no repeats, at most PALETTE_MAX, in order. */
export const normalizePalette = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const colors: string[] = [];
  for (const item of value) {
    const color = normalizePaletteColor(item);
    if (color && !colors.includes(color)) colors.push(color);
    if (colors.length === PALETTE_MAX) break;
  }
  return colors;
};

/** Whether `color` can be added: valid, not saved yet, and the palette has room. */
export const canAddPaletteColor = (palette: readonly string[], color: string): boolean => {
  const normalized = normalizePaletteColor(color);
  return Boolean(normalized) && !palette.includes(normalized!) && palette.length < PALETTE_MAX;
};

/** The palette with `color` added at the end; the same palette when it can't be added. */
export const addPaletteColor = (palette: readonly string[], color: string): string[] => {
  if (!canAddPaletteColor(palette, color)) return [...palette];
  return [...palette, normalizePaletteColor(color)!];
};

/** The palette without `color`. */
export const removePaletteColor = (palette: readonly string[], color: string): string[] => {
  const normalized = normalizePaletteColor(color);
  return palette.filter((item) => item !== normalized);
};
