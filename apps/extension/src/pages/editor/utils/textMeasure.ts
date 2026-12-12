// Text measurement utility using canvas context for accurate dimensions

/**
 * Line height, as a multiple of the font size, shared by the inline textarea, the Konva Text and
 * measureText, so the text being typed lands exactly where the committed text renders.
 */
export const TEXT_LINE_HEIGHT = 1.3;

let measureCanvas: HTMLCanvasElement | null = null;
let measureContext: CanvasRenderingContext2D | null = null;

/**
 * Get or create the measurement canvas context
 */
function getContext(): CanvasRenderingContext2D | null {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureContext = measureCanvas.getContext('2d');
  }
  return measureContext;
}

export interface TextMeasurement {
  /** Box width: at least 100 in auto-width mode, the wrap width otherwise. */
  width: number;
  height: number;
  lines: string[];
  /** The widest line as drawn, without the 100 px minimum. */
  contentWidth: number;
}

/** The canvas font string for a text: weight, size and family, in the order CSS expects. */
export const toCanvasFont = (fontSize: number, fontFamily: string, fontWeight?: string) =>
  `${fontWeight === 'bold' ? 'bold ' : ''}${fontSize}px ${fontFamily}`;

/**
 * Measures text dimensions for a given string
 */
export function measureText(
  text: string,
  fontSize: number,
  fontFamily: string,
  maxWidth: number | null = null,
  fontWeight: string = 'normal'
): TextMeasurement {
  if (!text) {
    return {
      width: 100, // Minimum width
      height: fontSize * TEXT_LINE_HEIGHT,
      lines: [''],
      contentWidth: 0,
    };
  }

  const ctx = getContext();
  if (!ctx) {
    return { width: 100, height: fontSize * TEXT_LINE_HEIGHT, lines: [''], contentWidth: 0 };
  }
  ctx.font = toCanvasFont(fontSize, fontFamily, fontWeight);

  const lineHeight = fontSize * TEXT_LINE_HEIGHT;

  // Split by explicit newlines first
  const paragraphs = text.split('\n');

  if (maxWidth === null) {
    // Auto-width mode: no wrapping, just measure each line
    let maxLineWidth = 0;
    const lines: string[] = [];

    for (const paragraph of paragraphs) {
      const measured = ctx.measureText(paragraph || ' ');
      maxLineWidth = Math.max(maxLineWidth, measured.width);
      lines.push(paragraph);
    }

    return {
      width: Math.max(100, Math.ceil(maxLineWidth)),
      height: Math.ceil(lines.length * lineHeight),
      lines,
      contentWidth: maxLineWidth,
    };
  } else {
    // Fixed-width mode: wrap text within maxWidth
    const lines: string[] = [];

    for (const paragraph of paragraphs) {
      const wrappedLines = wrapTextLine(ctx, paragraph, maxWidth);
      lines.push(...wrappedLines);
    }

    let contentWidth = 0;
    for (const line of lines) {
      contentWidth = Math.max(contentWidth, ctx.measureText(line).width);
    }

    return {
      width: maxWidth,
      height: Math.ceil(lines.length * lineHeight),
      lines,
      contentWidth: Math.min(maxWidth, contentWidth),
    };
  }
}

/**
 * Wrap a single line of text to fit within maxWidth
 */
function wrapTextLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (!text) return [''];

  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const measured = ctx.measureText(testLine);

    if (measured.width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.length > 0 ? lines : [''];
}

/**
 * Minimum text box width constant
 */
export const MIN_TEXT_WIDTH = 100;

const HEX_FILL_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Returns white or a dark slate depending on which contrasts better against
 * the given fill color, for use as outline/plate text companions.
 */
export function getContrastInk(fill: string): '#ffffff' | '#0f172a' {
  let hex = fill?.trim() ?? '';
  if (!HEX_FILL_PATTERN.test(hex)) return '#ffffff';
  if (hex.length === 4) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.55 ? '#0f172a' : '#ffffff';
}
