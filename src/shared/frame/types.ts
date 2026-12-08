// Types shared by the frame layout and rendering modules.

import type { FrameWindowStyle } from '../../types/settings';
import type { FrameBackgroundPresetTokens, FramePresetTokens } from '../frameTokens';
import type { WindowPalette } from './color';

export type Frame2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface FrameMetadata {
  pageTitle?: string;
  domain?: string;
  url?: string;
}

/**
 * Every size here is a CSS-px constant times `frameScale` times `downScale`, so a 2x capture gets
 * the same frame as a 1x one at double size.
 */
export interface FrameLayout {
  /** Image pixels per CSS pixel before any fit-to-limits downscale. */
  frameScale: number;
  downScale: number;
  /** One CSS px of decoration in output pixels: frameScale * downScale. */
  scaledUnit: number;
  windowStyle: FrameWindowStyle;
  canvasWidth: number;
  canvasHeight: number;
  /** The window: toolbar, gutter (inset style) and page. */
  cardX: number;
  cardY: number;
  cardWidth: number;
  cardHeight: number;
  /** Where the screenshot is drawn, at its (down)scaled size. */
  imageX: number;
  imageY: number;
  imageWidth: number;
  imageHeight: number;
  scaledPadding: number;
  /** Window material left, right and below the page in the inset style (0 when flat). */
  scaledGutter: number;
  /** Outer window corner radius. */
  scaledRadius: number;
  /** Page corner radius inside an inset window. */
  scaledInnerRadius: number;
  /** Ambient (wide) shadow blur and offset. */
  scaledShadowBlur: number;
  scaledShadowOffsetY: number;
  /** Contact (tight) shadow blur and offset. */
  scaledContactBlur: number;
  scaledContactOffsetY: number;
  /** Hairline width for the window and page outlines. */
  scaledStrokeWidth: number;
  scaledTopBarHeight: number;
  scaledWatermarkFontSize: number;
  /** Least distance from the canvas bottom to the watermark baseline. */
  scaledWatermarkMargin: number;
  scaledWatermarkLetterSpacing: number;
  /** Least gap between the window's bottom edge and the top of the watermark text. */
  scaledWatermarkCardGap: number;
  background: FrameBackgroundPresetTokens;
  preset: FramePresetTokens;
  themeName: 'light' | 'dark';
  /** Window colours, tinted from the background's dominant hue. */
  palette: WindowPalette;
}

/**
 * What the layout knows about the image's pixel density (image px per CSS px). Priority:
 * `pixelDensity`, then bitmap size over `sourceCssWidth`/`sourceCssHeight`, then `captureScale`.
 */
export interface FrameSizingContext {
  /** Explicit image px per CSS px (device pixel ratio x quality scale), when known. */
  pixelDensity?: number;
  sourceCssWidth?: number;
  sourceCssHeight?: number;
  /** Known capture scale; only used when neither of the above gives the density. */
  captureScale?: number;
}
