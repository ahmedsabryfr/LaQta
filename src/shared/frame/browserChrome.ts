// Browser chrome drawing: one slim toolbar with navigation glyphs and a centred address pill.
// Every size is in CSS px times layout.scaledUnit, so the toolbar follows the image density.

import type { FrameExportSettings } from '../../types/settings';
import { DEFAULT_FRAME_TITLE } from '../frameTokens';
import type { WindowPalette } from './color';
import { FRAME_STROKE_WIDTH_MIN } from './layout';
import { drawRoundedRectPath } from './primitives';
import type { Frame2DContext, FrameLayout, FrameMetadata } from './types';

const FONT_STACK = 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
const ELLIPSIS = '…';

// Toolbar furniture, CSS px.
const EDGE_INSET = 18;
const GLYPH_STROKE = 1.5;
const GLYPH_GAP = 26;
const CHEVRON_HALF = 4.25;
const CHEVRON_DEPTH = 4.25;
const RELOAD_RADIUS = 5;
const NAV_WIDTH = 2 * GLYPH_GAP + RELOAD_RADIUS * 2;
const PILL_HEIGHT = 28;
// 8 matches the page's inner radius; a full pill (14) works too but reads softer than the page.
const PILL_RADIUS = 8;
const PILL_WIDTH_SHARE = 0.4;
const PILL_MIN = 120;
const PILL_MAX = 520;
const PILL_GAP = 16;
const PILL_PADDING_X = 14;
const LOCK_WIDTH = 8;
const LOCK_BODY_HEIGHT = 6;
const LOCK_SHACKLE_RADIUS = 2.4;
const LOCK_GAP = 7;
const TEXT_SIZE = 12.5;
const KEBAB_DOT = 1.35;
const KEBAB_SPACING = 4.2;

export const truncateText = (ctx: Frame2DContext, text: string, maxWidth: number): string => {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0) {
    const candidate = `${text.slice(0, end).trimEnd()}${ELLIPSIS}`;
    if (ctx.measureText(candidate).width <= maxWidth) return candidate;
    end -= 1;
  }
  return '';
};

interface AddressSegment {
  text: string;
  dim: boolean;
}

/** What the pill shows for the URL mode; empty for `none`. `secure` adds the padlock. */
export const resolveAddress = (
  frameSettings: FrameExportSettings,
  metadata?: FrameMetadata
): { segments: AddressSegment[]; secure: boolean } => {
  const mode = frameSettings.urlMode;
  if (mode === 'none') return { segments: [], secure: false };
  if (mode === 'title') {
    const text = metadata?.pageTitle || metadata?.domain || DEFAULT_FRAME_TITLE;
    return { segments: [{ text, dim: false }], secure: false };
  }
  const url = metadata?.url || '';
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i.exec(url);
  if (mode === 'domain' || !match) {
    const text = metadata?.domain || match?.[2] || metadata?.pageTitle || DEFAULT_FRAME_TITLE;
    const secure = match ? match[1].toLowerCase() === 'https' : Boolean(metadata?.domain);
    return { segments: [{ text, dim: false }], secure };
  }
  const [, scheme, host, path, query] = match;
  const rest = `${path === '/' ? '' : path}${query || ''}`;
  return {
    segments: [{ text: host, dim: false }, ...(rest ? [{ text: rest, dim: true }] : [])],
    secure: scheme.toLowerCase() === 'https',
  };
};

const drawChevron = (
  ctx: Frame2DContext,
  cx: number,
  cy: number,
  u: number,
  direction: -1 | 1,
  color: string
) => {
  const tipX = cx + (direction * CHEVRON_DEPTH * u) / 2;
  const backX = cx - (direction * CHEVRON_DEPTH * u) / 2;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(backX, cy - CHEVRON_HALF * u);
  ctx.lineTo(tipX, cy);
  ctx.lineTo(backX, cy + CHEVRON_HALF * u);
  ctx.stroke();
};

const drawReload = (ctx: Frame2DContext, cx: number, cy: number, u: number, color: string) => {
  const r = RELOAD_RADIUS * u;
  const start = -Math.PI * 0.3;
  const end = Math.PI * 1.45;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, end);
  ctx.stroke();
  // Arrow head at the start of the arc, pointing along the turn.
  const hx = cx + Math.cos(start) * r;
  const hy = cy + Math.sin(start) * r;
  const head = 2.6 * u;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(hx + head * 0.9, hy - head * 0.2);
  ctx.lineTo(hx - head * 0.55, hy - head * 1.05);
  ctx.lineTo(hx - head * 0.2, hy + head * 0.75);
  ctx.closePath();
  ctx.fill();
};

const drawPadlock = (ctx: Frame2DContext, x: number, cy: number, u: number, color: string) => {
  const w = LOCK_WIDTH * u;
  const bodyH = LOCK_BODY_HEIGHT * u;
  const shackleR = LOCK_SHACKLE_RADIUS * u;
  const total = bodyH + shackleR * 1.9;
  const top = cy - total / 2;
  const bodyTop = top + shackleR * 1.9;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(FRAME_STROKE_WIDTH_MIN * 0.75, 1.3 * u);
  ctx.beginPath();
  ctx.moveTo(x + w / 2 - shackleR, bodyTop);
  ctx.lineTo(x + w / 2 - shackleR, top + shackleR);
  ctx.arc(x + w / 2, top + shackleR, shackleR, Math.PI, 0);
  ctx.lineTo(x + w / 2 + shackleR, bodyTop);
  ctx.stroke();
  ctx.fillStyle = color;
  drawRoundedRectPath(ctx, x, bodyTop, w, bodyH, 1.6 * u);
  ctx.fill();
};

const drawKebab = (ctx: Frame2DContext, cx: number, cy: number, u: number, color: string) => {
  ctx.fillStyle = color;
  for (const k of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy + k * KEBAB_SPACING * u, KEBAB_DOT * u, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** Draws the address text segments into [left, left + maxWidth], truncating the tail. */
const drawSegments = (
  ctx: Frame2DContext,
  segments: AddressSegment[],
  left: number,
  cy: number,
  maxWidth: number,
  palette: WindowPalette
) => {
  let x = left;
  let room = maxWidth;
  for (let i = 0; i < segments.length && room > 0; i += 1) {
    const full = segments[i].text;
    const width = ctx.measureText(full).width;
    const fits = width <= room;
    const text = fits ? full : truncateText(ctx, full, room);
    if (!text) break;
    ctx.fillStyle = segments[i].dim ? palette.textDim : palette.text;
    ctx.fillText(text, x, cy);
    const used = ctx.measureText(text).width;
    x += used;
    room -= used;
    if (!fits) break;
  }
};

const measureSegments = (ctx: Frame2DContext, segments: AddressSegment[]): number =>
  segments.reduce((sum, s) => sum + ctx.measureText(s.text).width, 0);

/** Draws the toolbar (steps 4-7 of the frame render); expects the window clip to be active. */
export const drawBrowserChrome = (
  ctx: Frame2DContext,
  layout: FrameLayout,
  normalizedSettings: FrameExportSettings,
  metadata?: FrameMetadata
): void => {
  const { cardX, cardY, cardWidth, scaledTopBarHeight: bar, scaledUnit: u, palette } = layout;
  const cy = cardY + bar / 2;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(FRAME_STROKE_WIDTH_MIN * 0.75, GLYPH_STROKE * u);

  // Step 4: pill width. Navigation glyphs sit left, a menu glyph right; the pill stays centred
  // between them and the glyphs drop out when the window is too narrow for both. The pill grows
  // past its usual share to fit its text, up to the room it has. `none` shows no pill.
  const { segments, secure } = resolveAddress(normalizedSettings, metadata);
  ctx.font = `500 ${TEXT_SIZE * u}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const padX = PILL_PADDING_X * u;
  const lockSpace = secure ? (LOCK_WIDTH + LOCK_GAP) * u : 0;
  const desired = measureSegments(ctx, segments) + lockSpace + padX * 2;
  const navRight = (EDGE_INSET + NAV_WIDTH + PILL_GAP) * u;
  const target = Math.min(
    PILL_MAX * u,
    Math.max(PILL_MIN * u, cardWidth * PILL_WIDTH_SHARE, desired)
  );
  const roomWithNav = cardWidth - navRight * 2;
  const showNav = roomWithNav >= PILL_MIN * u;
  const room = showNav ? roomWithNav : cardWidth - EDGE_INSET * u * 2;
  const pillWidth = segments.length ? Math.max(0, Math.min(target, room)) : 0;
  const pillHeight = Math.min(PILL_HEIGHT * u, bar - 10 * u);
  const pillX = cardX + (cardWidth - pillWidth) / 2;
  const pillY = cy - pillHeight / 2;

  // Step 5: navigation and menu glyphs.
  if (showNav) {
    const x0 = cardX + EDGE_INSET * u + CHEVRON_DEPTH * u * 0.5;
    drawChevron(ctx, x0, cy, u, -1, palette.glyph);
    drawChevron(ctx, x0 + GLYPH_GAP * u, cy, u, 1, palette.glyphDim);
    drawReload(ctx, x0 + GLYPH_GAP * 2 * u + RELOAD_RADIUS * u * 0.4, cy, u, palette.glyph);
    drawKebab(ctx, cardX + cardWidth - (EDGE_INSET + 2) * u, cy, u, palette.glyph);
  }

  // Step 6: the address pill.
  if (pillWidth > 0) {
    drawRoundedRectPath(
      ctx,
      pillX,
      pillY,
      pillWidth,
      pillHeight,
      Math.min(PILL_RADIUS * u, pillHeight / 2)
    );
    ctx.fillStyle = palette.pill;
    ctx.fill();
  }

  // Step 7: padlock and address text, centred as a group; left-aligned once it overflows.
  if (pillWidth > 0) {
    const inner = pillWidth - padX * 2;
    const withLock = secure && inner > lockSpace + 24 * u;
    const lock = withLock ? lockSpace : 0;
    const textRoom = Math.max(0, inner - lock);
    const groupWidth = lock + Math.min(textRoom, measureSegments(ctx, segments));
    const left = pillX + padX + Math.max(0, (inner - groupWidth) / 2);
    if (withLock) drawPadlock(ctx, left, cy, u, palette.textDim);
    drawSegments(ctx, segments, left + lock, cy, textRoom, palette);
  }

  // Flat windows separate the toolbar from the page with a hairline.
  if (layout.windowStyle === 'flat') {
    const line = Math.max(FRAME_STROKE_WIDTH_MIN, layout.scaledStrokeWidth);
    ctx.fillStyle = palette.separator;
    ctx.fillRect(cardX, cardY + bar - line, cardWidth, line);
  }
  ctx.restore();
};
