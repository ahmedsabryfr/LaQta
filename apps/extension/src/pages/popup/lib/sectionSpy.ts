export interface SectionOffset {
  id: string;
  /** Distance from the top of the scroll container's content to the section's top edge. */
  top: number;
}

/** A section counts as current once its top edge is within this distance of the viewport top. */
const ACTIVATION_OFFSET_PX = 40;
/**
 * The last sections can sit too close to the bottom to ever reach the top of the view (the body
 * stops scrolling first). Those get their switch points spread over the last stretch of scroll,
 * this many pixels apart, so a wheel scroll still passes through each of them in order.
 */
const TAIL_STEP_PX = 120;

/**
 * Picks the section to highlight while scrolling: the last one whose switch point has passed.
 * A section's switch point is where its top is within `ACTIVATION_OFFSET_PX` of the view's top,
 * except for sections that can barely be reached before the bottom, whose points are spread over
 * the final scroll range. The last section is therefore current at the very bottom.
 */
export const pickActiveSection = (
  sections: ReadonlyArray<SectionOffset>,
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number
): string | null => {
  if (sections.length === 0) return null;
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  if (maxScroll === 0) return sections[0].id;

  const natural = sections.map((section) => section.top - ACTIVATION_OFFSET_PX);
  const tailCount = natural.filter((point) => point > maxScroll - TAIL_STEP_PX).length;
  const step = Math.min(TAIL_STEP_PX, maxScroll / Math.max(1, tailCount));
  const firstTail = sections.length - tailCount;

  let current = sections[0].id;
  let previousPoint = -Infinity;
  sections.forEach((section, index) => {
    const point =
      index >= firstTail
        ? Math.max(previousPoint, maxScroll - (sections.length - index) * step)
        : natural[index];
    previousPoint = point;
    if (point <= scrollTop) current = section.id;
  });
  return current;
};
