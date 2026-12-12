// Fits a highlight to the line of text under a drag, and picks the marker for dark UIs. Pure
// functions over raw RGBA pixels, so they run (and are tested) without a canvas.

/** A block of image pixels: RGBA rows, and where the block sits in the image. */
export interface PixelWindow {
  data: ArrayLike<number>;
  width: number;
  height: number;
  /** The block's top-left corner, in image pixels. */
  x: number;
  y: number;
}

export interface DragLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface BandFit {
  x: number;
  y: number;
  width: number;
  height: number;
  /** False when no text was found near the drag; the band is then the plain fallback. */
  found: boolean;
}

export interface FitOptions {
  /** Image pixels per 1x unit (the annotation resolution scale). */
  scale: number;
  /** Band height, in image pixels, when no text is found. */
  fallbackHeight: number;
  /** Line covers the text; Underline is a bar under it. */
  mode: 'line' | 'underline';
}

/** How far above and below the drag, in 1x units, to look for the text line. */
const SEARCH_RADIUS = 48;
/** How far past the drag's ends, in 1x units, the band may grow to finish a word. */
const WORD_REACH = 240;
/** A pixel this far (0–255) from the background's brightness counts as ink. */
const INK_DELTA = 56;
/**
 * Text covers well under two thirds of its own line box. Denser "ink" is a photo or a filled
 * block, where fitting would grab the whole area, so the plain band is used instead.
 */
const MAX_TEXT_INK_DENSITY = 0.65;
/**
 * A column (or row) that is ink over this share of the search window is a rule: a grid line,
 * a border or a table rule. No glyph spans the whole window, so rules are not counted as text.
 */
const RULE_SHARE = 0.9;

/** Where to read pixels for a fit: the drag's span widened for word ends, and the search rows. */
export const getBandSearchRect = (drag: DragLine, scale: number) => {
  const reach = WORD_REACH * scale;
  const radius = SEARCH_RADIUS * scale;
  const left = Math.min(drag.x0, drag.x1);
  const right = Math.max(drag.x0, drag.x1);
  const centerY = (drag.y0 + drag.y1) / 2;
  return {
    x: left - reach,
    y: centerY - radius,
    width: right - left + reach * 2,
    height: radius * 2,
  };
};

const lumaAt = (data: ArrayLike<number>, index: number) =>
  0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

/** The median brightness (0–255) of the pixels in a block of the window. */
export const medianLuma = (
  win: PixelWindow,
  left: number,
  top: number,
  right: number,
  bottom: number
): number => {
  const histogram = new Uint32Array(256);
  let count = 0;
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) {
      histogram[Math.round(lumaAt(win.data, (row * win.width + col) * 4))] += 1;
      count += 1;
    }
  }
  let seen = 0;
  for (let value = 0; value < 256; value += 1) {
    seen += histogram[value];
    if (seen * 2 >= count) return value;
  }
  return 255;
};

const fallbackBand = (drag: DragLine, options: FitOptions): BandFit => {
  const left = Math.min(drag.x0, drag.x1);
  const right = Math.max(drag.x0, drag.x1);
  const centerY = (drag.y0 + drag.y1) / 2;
  const height =
    options.mode === 'underline'
      ? Math.max(2 * options.scale, options.fallbackHeight * 0.18)
      : options.fallbackHeight;
  const y = options.mode === 'underline' ? centerY : centerY - height / 2;
  return { x: left, y, width: Math.max(1, right - left), height, found: false };
};

/**
 * Fits a band to the text line under a mostly horizontal drag. It finds the rows of ink nearest
 * the drag (ink is anything well away from the background's brightness), grows them into the
 * line (allowing the small gaps inside letters), then moves the ends out to the nearest word gap
 * so no word is cut in half. Line pads the band around the text; Underline is a bar just under
 * it. With no text near the drag it returns the plain band from `fallbackHeight`.
 */
export const fitTextBand = (win: PixelWindow, drag: DragLine, options: FitOptions): BandFit => {
  const { scale } = options;
  if (win.width < 1 || win.height < 1) return fallbackBand(drag, options);
  const maxCol = win.width - 1;
  const maxRow = win.height - 1;
  let spanLeft = clampInt(Math.min(drag.x0, drag.x1) - win.x, 0, maxCol);
  let spanRight = clampInt(Math.max(drag.x0, drag.x1) - win.x, 0, maxCol);
  if (spanRight - spanLeft < 2) {
    spanLeft = Math.max(0, spanLeft - 2);
    spanRight = Math.min(maxCol, spanRight + 2);
  }
  const centerRow = clampInt((drag.y0 + drag.y1) / 2 - win.y, 0, maxRow);

  const background = medianLuma(win, spanLeft, 0, spanRight, maxRow);
  const ink = new Uint8Array(win.width * win.height);
  for (let index = 0; index < ink.length; index += 1) {
    ink[index] = Math.abs(lumaAt(win.data, index * 4) - background) > INK_DELTA ? 1 : 0;
  }
  // Clear the rules (grid lines, borders) so text on a grid is measured on its own.
  let textCols = 0;
  for (let col = 0; col <= maxCol; col += 1) {
    let count = 0;
    for (let row = 0; row <= maxRow; row += 1) count += ink[row * win.width + col];
    if (count >= win.height * RULE_SHARE) {
      for (let row = 0; row <= maxRow; row += 1) ink[row * win.width + col] = 0;
    } else {
      textCols += 1;
    }
  }
  for (let row = 0; row <= maxRow; row += 1) {
    let count = 0;
    for (let col = 0; col <= maxCol; col += 1) count += ink[row * win.width + col];
    if (textCols > 0 && count >= textCols * RULE_SHARE)
      ink.fill(0, row * win.width, (row + 1) * win.width);
  }
  const isInk = (col: number, row: number) => ink[row * win.width + col] === 1;

  const rowInk = new Uint32Array(win.height);
  for (let row = 0; row <= maxRow; row += 1) {
    let count = 0;
    for (let col = spanLeft; col <= spanRight; col += 1) if (isInk(col, row)) count += 1;
    rowInk[row] = count;
  }
  const minRowInk = Math.max(1, Math.floor((spanRight - spanLeft + 1) * 0.01));
  const isTextRow = (row: number) => row >= 0 && row <= maxRow && rowInk[row] >= minRowInk;

  // The ink row nearest the drag; rows above win ties (a drag tends to sit low on its line).
  let seed = -1;
  for (let distance = 0; distance <= maxRow && seed < 0; distance += 1) {
    if (isTextRow(centerRow - distance)) seed = centerRow - distance;
    else if (isTextRow(centerRow + distance)) seed = centerRow + distance;
  }
  if (seed < 0) return fallbackBand(drag, options);

  // Grow over the gaps inside a line (the dot of an i, a thin stroke) but not between lines.
  const innerGap = Math.max(1, Math.round(scale));
  const grow = (from: number, step: 1 | -1) => {
    let edge = from;
    let probe = from + step;
    while (probe >= 0 && probe <= maxRow) {
      if (isTextRow(probe)) {
        edge = probe;
        probe += step;
        continue;
      }
      let bridged = false;
      for (let skip = 1; skip <= innerGap; skip += 1) {
        if (isTextRow(probe + step * skip)) {
          probe += step * skip;
          bridged = true;
          break;
        }
      }
      if (!bridged) break;
    }
    return edge;
  };
  const coreTop = grow(seed, -1);
  const coreBottom = grow(seed, 1);
  const coreHeight = coreBottom - coreTop + 1;
  // A rule or a stray mark, not a line of text.
  if (coreHeight < Math.max(4, 5 * scale)) return fallbackBand(drag, options);

  // The dragged words may have no descenders (or ascenders) while the words at the band's ends
  // do. Measure the line across the whole window, so the band covers the full line height and
  // the word gaps below are judged against it. Growth is capped so it never reaches the next line.
  const lineRowHasInk = (row: number) => {
    for (let col = 0; col <= maxCol; col += 1) if (isInk(col, row)) return true;
    return false;
  };
  const extend = (from: number, step: 1 | -1, limit: number) => {
    let edge = from;
    for (let probe = from + step, gap = 0; Math.abs(probe - from) <= limit; probe += step) {
      if (probe < 0 || probe > maxRow) break;
      if (lineRowHasInk(probe)) {
        edge = probe;
        gap = 0;
      } else if (++gap > innerGap) {
        break;
      }
    }
    return edge;
  };
  const top = extend(coreTop, -1, Math.round(coreHeight * 0.3));
  const bottom = extend(coreBottom, 1, Math.round(coreHeight * 0.45));
  const textHeight = bottom - top + 1;

  const colHasInk = new Uint8Array(win.width);
  for (let col = 0; col <= maxCol; col += 1) {
    for (let row = top; row <= bottom; row += 1) {
      if (isInk(col, row)) {
        colHasInk[col] = 1;
        break;
      }
    }
  }

  const wordGap = Math.max(2, Math.round(textHeight * 0.3));
  const maxReach = Math.round(textHeight * 6);
  /** The word edge at or beyond `col` going in `step`: the last ink column before a word gap. */
  const findWordEdge = (col: number, step: 1 | -1) => {
    let edge = col;
    let empty = 0;
    for (let probe = col; probe >= 0 && probe <= maxCol; probe += step) {
      if (Math.abs(probe - col) > maxReach) break;
      if (colHasInk[probe]) {
        edge = probe;
        empty = 0;
      } else if (++empty >= wordGap) {
        break;
      }
    }
    return edge;
  };
  /** The first ink column from `col` toward `limit`, or -1. */
  const findInk = (col: number, limit: number) => {
    const step = limit >= col ? 1 : -1;
    for (let probe = col; step > 0 ? probe <= limit : probe >= limit; probe += step) {
      if (colHasInk[probe]) return probe;
    }
    return -1;
  };

  // An end inside a word moves out to the word's edge; an end in a word gap moves in to the text.
  // An end between two letters of a word counts as inside it (the gap is narrower than a space).
  const outward = (col: number, step: 1 | -1, limit: number) => {
    const edge = findWordEdge(col, step);
    return colHasInk[edge] ? edge : findInk(col, limit);
  };
  let left = outward(spanLeft, -1, spanRight);
  let right = outward(spanRight, 1, spanLeft);
  if (left < 0 || right < 0 || right < left) {
    left = spanLeft;
    right = spanRight;
  }

  let inkCount = 0;
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) if (isInk(col, row)) inkCount += 1;
  }
  if (inkCount > textHeight * (right - left + 1) * MAX_TEXT_INK_DENSITY) {
    return fallbackBand(drag, options);
  }
  // Text turns ink on and off many times along a row: each letter has a stroke or two. A
  // gradient, a filled block or a photo's smooth area changes once or twice per row.
  let transitions = 0;
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left + 1; col <= right; col += 1) {
      if (isInk(col, row) !== isInk(col - 1, row)) transitions += 1;
    }
  }
  const minTransitions = Math.max(3, (right - left + 1) / (textHeight * 2));
  if (transitions < textHeight * minTransitions) return fallbackBand(drag, options);

  if (options.mode === 'underline') {
    const thickness = Math.max(2 * scale, Math.round(textHeight * 0.12));
    const gap = Math.max(1, Math.round(textHeight * 0.08));
    return {
      x: win.x + left,
      y: win.y + bottom + 1 + gap,
      width: right - left + 1,
      height: thickness,
      found: true,
    };
  }

  const padY = Math.round(textHeight * 0.18);
  const padX = Math.round(textHeight * 0.2);
  return {
    x: win.x + left - padX,
    y: win.y + top - padY,
    width: right - left + 1 + padX * 2,
    height: textHeight + padY * 2,
    found: true,
  };
};

/** Under this median brightness (0–255) a highlight counts as on a dark UI. */
export const DARK_UI_LUMA = 90;

/**
 * Light (multiply) or dark-UI (lighten) marker, from the median brightness of the pixels under
 * the highlight. Multiply on a dark background would vanish; lighten tints it and leaves light
 * text alone.
 */
export const chooseMarkerTone = (
  win: PixelWindow,
  rect: { x: number; y: number; width: number; height: number }
): 'light' | 'dark' => {
  const left = clampInt(rect.x - win.x, 0, win.width - 1);
  const top = clampInt(rect.y - win.y, 0, win.height - 1);
  const right = clampInt(rect.x + rect.width - 1 - win.x, left, win.width - 1);
  const bottom = clampInt(rect.y + rect.height - 1 - win.y, top, win.height - 1);
  return medianLuma(win, left, top, right, bottom) < DARK_UI_LUMA ? 'dark' : 'light';
};

/** The deep shade a dark-UI marker draws with `lighten`, from its light marker colour. */
export const getDarkMarkerColor = (color: string): string => {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return '#5b4a00';
  const value = Number.parseInt(match[1], 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return `#${channels
    .map((channel) =>
      Math.round(channel * 0.42)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
};
