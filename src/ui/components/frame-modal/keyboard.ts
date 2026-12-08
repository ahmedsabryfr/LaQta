// Arrow-key movement for radio groups and tab lists (roving tabindex): one stop in the Tab order,
// arrow keys move the selection and the focus together.

export interface RovingOptions {
  /** Items per row for a grid; 0 or 1 for a single row or column. */
  columns?: number;
  /** Which arrow keys move a one-dimensional group. Grids use all four. */
  orientation?: 'horizontal' | 'vertical' | 'both';
  /** Wrap from the last item to the first and back. */
  wrap?: boolean;
}

/**
 * The index an arrow, Home or End key moves to, or null when the key does not move the group.
 * Grids move by a row on Up and Down and stay put at the top or bottom edge.
 */
export const nextRovingIndex = (
  key: string,
  index: number,
  count: number,
  { columns = 0, orientation = 'both', wrap = true }: RovingOptions = {}
): number | null => {
  if (count <= 0) return null;
  const last = count - 1;
  const step = (delta: number): number => {
    const next = index + delta;
    if (next < 0) return wrap ? last : 0;
    if (next > last) return wrap ? 0 : last;
    return next;
  };
  const horizontal = columns > 1 || orientation !== 'vertical';
  const vertical = columns > 1 || orientation !== 'horizontal';

  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return last;
    case 'ArrowLeft':
      return horizontal ? step(-1) : null;
    case 'ArrowRight':
      return horizontal ? step(1) : null;
    case 'ArrowUp':
      if (!vertical) return null;
      return columns > 1 ? (index - columns >= 0 ? index - columns : index) : step(-1);
    case 'ArrowDown':
      if (!vertical) return null;
      return columns > 1 ? (index + columns <= last ? index + columns : index) : step(1);
    default:
      return null;
  }
};
