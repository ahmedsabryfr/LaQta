# Canvas 2D API — Complete Guide

A practical guide to the Canvas 2D API, explained through real examples from this project.

---

## Table of Contents

1. [What is Canvas?](#1-what-is-canvas)
2. [Creating a Canvas](#2-creating-a-canvas)
3. [The Coordinate System](#3-the-coordinate-system)
4. [Drawing Rectangles](#4-drawing-rectangles)
5. [Paths — The Core Drawing Primitive](#5-paths--the-core-drawing-primitive)
6. [Curves](#6-curves)
7. [Fills and Strokes](#7-fills-and-strokes)
8. [Gradients](#8-gradients)
9. [Shadows](#9-shadows)
10. [Text](#10-text)
11. [Images — drawImage()](#11-images--drawimage)
12. [Clipping](#12-clipping)
13. [State Management — save() and restore()](#13-state-management--save-and-restore)
14. [Transparency — globalAlpha](#14-transparency--globalalpha)
15. [OffscreenCanvas](#15-offscreencanvas)
16. [Canvas as a Measurement Tool](#16-canvas-as-a-measurement-tool)
17. [Exporting Canvas Content](#17-exporting-canvas-content)
18. [Memory Cleanup](#18-memory-cleanup)
19. [Konva.js — Canvas Abstraction](#19-konvajs--canvas-abstraction)
20. [Real-World Pipeline: How a Framed Screenshot is Built](#20-real-world-pipeline-how-a-framed-screenshot-is-built)

---

## 1. What is Canvas?

Canvas is an HTML element that gives you a pixel-level drawing surface. Unlike DOM elements that are described declaratively (HTML/CSS), canvas is **imperative** — you write step-by-step instructions to draw pixels.

Think of it as a blank sheet of paper. The browser gives you a pen (`ctx` — the 2D context), and you tell it exactly where to move, draw lines, fill shapes, and place images.

**When to use Canvas over DOM:**

- Pixel-level image composition (combining screenshots with frames)
- Custom shapes that CSS can't easily express
- Performance-sensitive rendering (games, charts, animations)
- Generating exportable images (PNG, JPEG, WebP)

---

## 2. Creating a Canvas

There are two ways to create a canvas:

### DOM Canvas (in the browser page)

```ts
// exportComposer.ts
const canvas = document.createElement('canvas');
canvas.width = layout.canvasWidth;
canvas.height = layout.canvasHeight;
const ctx = canvas.getContext('2d');
```

This creates an invisible canvas in memory. It's never added to the page — it's just used for drawing and exporting.

### OffscreenCanvas (in service workers)

```ts
// background/capture/framing.ts
const canvas = new OffscreenCanvas(layout.canvasWidth, layout.canvasHeight);
const ctx = canvas.getContext('2d');
```

Service workers don't have access to the DOM, so `document.createElement('canvas')` won't work. `OffscreenCanvas` is the headless alternative — same API, no DOM required.

In this project, both are used through a unified type:

```ts
// src/shared/frame/types.ts
type Frame2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
```

This lets the same rendering code work in both environments.

Frame code lives in `src/shared/frame/`: `layout.ts` (sizing math), `browserChrome.ts` (the toolbar: navigation glyphs, address pill, menu glyph), `background.ts` (the backdrop and the window's two shadows), `mesh.ts`, `gradient.ts`, `color.ts` and `customBackground.ts` (backdrop colours and the window palette), `shadow.ts` (shadow passes), `watermark.ts` and `watermarkInk.ts` (the watermark and its ink choice), `primitives.ts` (rounded-rectangle paths), `render.ts` (`renderFrame`), with `src/shared/frameRenderer.ts` as the re-exporting entry point. Snippet labels below that say `frameRenderer.ts` refer to this module group.

---

## 3. The Coordinate System

Canvas uses a coordinate system where:

- **(0, 0)** is the **top-left** corner
- **x** increases to the **right**
- **y** increases **downward**

```
(0,0) ──────────────── x+
  │
  │      Canvas
  │
  y+
```

All positions and sizes are in **pixels**. There are no CSS units — everything is raw pixel values.

---

## 4. Drawing Rectangles

The simplest drawing operation. No path needed.

### fillRect — Solid rectangle

```ts
// background.ts — fillFrameBackground(), the fallback when pixels cannot be written
ctx.fillStyle = background.backgroundColorA;
ctx.fillRect(0, 0, canvasWidth, canvasHeight);
```

`fillRect(x, y, width, height)` fills a rectangle immediately. No `beginPath()` needed.

### Used in this project for:

- Filling the entire canvas background (the fallback path; see [Gradients](#8-gradients))
- The hairline that separates the toolbar from the page in a flat window (`browserChrome.ts`)

---

## 5. Paths — The Core Drawing Primitive

Most canvas drawing revolves around **paths**. A path is a sequence of connected points. You build it step by step, then fill or stroke it.

### The pattern:

```ts
ctx.beginPath(); // 1. Start a new path
ctx.moveTo(x, y); // 2. Move pen to start position (no line drawn)
ctx.lineTo(x2, y2); // 3. Draw line to next point
ctx.lineTo(x3, y3); // 4. Continue drawing
ctx.closePath(); // 5. Close the shape (connects last point to first)
ctx.fill(); // 6. Fill the enclosed area
// or ctx.stroke();      // 6. Draw the outline
```

### Real example — The back and forward chevrons:

```ts
// browserChrome.ts — drawChevron()
ctx.strokeStyle = color;
ctx.beginPath();
ctx.moveTo(backX, cy - CHEVRON_HALF * u);
ctx.lineTo(tipX, cy);
ctx.lineTo(backX, cy + CHEVRON_HALF * u);
ctx.stroke();
```

Key detail: the path is never closed. `stroke()` draws only the two segments, which makes a "<" or ">" shape. The renderer sets `lineCap` and `lineJoin` to `'round'` once for the whole toolbar, so the tip and the ends come out soft.

### Real example — The menu glyph (three dots):

```ts
// browserChrome.ts — drawKebab()
ctx.fillStyle = color;
for (const k of [-1, 0, 1]) {
  ctx.beginPath();
  ctx.arc(cx, cy + k * KEBAB_SPACING * u, KEBAB_DOT * u, 0, Math.PI * 2);
  ctx.fill();
}
```

Each dot is its own `beginPath()` and `arc()`, filled immediately. `drawReload` and `drawPadlock` in the same file combine `arc()` with `lineTo()` in one path to build the reload arrow and the padlock shackle.

---

## 6. Curves

### quadraticCurveTo — One control point

`quadraticCurveTo(cpx, cpy, endX, endY)` draws a curve from the current position to `(endX, endY)`, pulled toward the control point `(cpx, cpy)`.

```
  current ─── ● control point
               \
                \
                 ● end
```

### Real example — Rounded rectangle corners:

```ts
// primitives.ts — traceRoundedRectPath(), called by drawRoundedRectPath() after beginPath()
const r = Math.max(0, Math.min(radius, width / 2, height / 2)); // never larger than half a side
ctx.moveTo(x + r, y); // Start after top-left curve
ctx.lineTo(x + width - r, y); // Top edge
ctx.quadraticCurveTo(x + width, y, x + width, y + r); // Top-right corner
ctx.lineTo(x + width, y + height - r); // Right edge
ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height); // Bottom-right
ctx.lineTo(x + r, y + height); // Bottom edge
ctx.quadraticCurveTo(x, y + height, x, y + height - r); // Bottom-left
ctx.lineTo(x, y + r); // Left edge
ctx.quadraticCurveTo(x, y, x + r, y); // Top-left corner
ctx.closePath();
```

Each corner is a quarter-circle arc. The control point sits at the actual corner, and the curve sweeps from one edge to the adjacent edge.

```
    moveTo ──────── lineTo
    ╭                    ╲ quadraticCurveTo
    │                     │
    quadraticCurveTo      lineTo
    │                     │
    ╰ ─────── lineTo ─── ╯
```

### Real example — The reload glyph (arcs):

```ts
// browserChrome.ts — drawReload()
const start = -Math.PI * 0.3;
const end = Math.PI * 1.45;
ctx.beginPath();
ctx.arc(cx, cy, r, start, end);
ctx.stroke();
```

`arc(x, y, radius, startAngle, endAngle)` takes angles in radians, measured clockwise from the positive x axis. Stopping short of a full turn leaves the gap where the arrow head is drawn.

### bezierCurveTo — Two control points

`bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY)` — more complex curves with two control points. Used in the editor for curved arrows (via Konva's `sceneFunc`).

---

## 7. Fills and Strokes

Every path can be **filled** (solid inside) or **stroked** (outline only).

### fillStyle — What color to fill with

```ts
ctx.fillStyle = '#202124'; // Hex color
ctx.fillStyle = 'rgba(15, 23, 42, 0.68)'; // Semi-transparent
ctx.fill(); // Fills the current path
```

### strokeStyle — What color to stroke with

```ts
ctx.strokeStyle = palette.outerStroke;
ctx.lineWidth = Math.max(1, scaledStrokeWidth); // How thick
ctx.lineCap = 'round'; // Line end style: butt | round | square
ctx.stroke(); // Strokes the current path
```

### Important: stroke is centered on the path

When you stroke a path, the line is drawn **centered** on the path — half inside, half outside. The frame renderer accounts for this by moving the path in by half the line width, so the whole hairline lands inside the shape:

```ts
// render.ts — Step 9: window outline for an inset window
const hairline = Math.max(FRAME_STROKE_WIDTH_MIN, scaledStrokeWidth);
drawRoundedRectPath(
  ctx,
  cardX + hairline / 2,
  cardY + hairline / 2,
  cardWidth - hairline,
  cardHeight - hairline,
  Math.max(0, scaledRadius - hairline / 2)
);
ctx.strokeStyle = palette.outerStroke;
ctx.lineWidth = hairline;
ctx.stroke();
```

The screenshot itself is never shrunk to make room for a stroke (see [Images](#11-images--drawimage)).

---

## 8. Gradients

### createLinearGradient

```ts
// background.ts — fillFrameBackground(), the canvas gradient fallback
const gradient = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
gradient.addColorStop(0, background.backgroundColorA); // Start color
gradient.addColorStop(1, background.backgroundColorB); // End color
ctx.fillStyle = gradient; // Use gradient as fill
ctx.fillRect(0, 0, canvasWidth, canvasHeight);
```

`createLinearGradient(x1, y1, x2, y2)` defines the gradient direction:

- `(0, 0) → (width, height)` = diagonal (top-left → bottom-right)
- `(0, 0) → (width, 0)` = horizontal
- `(0, 0) → (0, height)` = vertical

You can add multiple stops: `gradient.addColorStop(0.5, '#ff0000')` for a midpoint color.

### When a gradient is not enough: per-pixel backdrops

The framed export's backdrops are mesh gradients (several colour blobs blended together), which `createLinearGradient` cannot express. When `ImageData` exists, which is always the case in the extension, `fillFrameBackground` computes each preset pixel by pixel and writes it in horizontal bands with `putImageData`. The same pass blends the window's shadows into those pixels. The linear gradient above is only the fallback when pixels cannot be written or a colour cannot be parsed. Per-pixel painting is the right tool when the effect is a function of position that canvas has no built-in for, and it avoids `shadowBlur`, which is slow on large canvases.

---

## 9. Shadows

Canvas can apply shadows to any filled shape.

```ts
// background.ts — drawFrameCardShadow(): two stacked shadows under the window
ctx.save();
ctx.fillStyle = palette.surface;
for (const layer of layers) {
  drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
  ctx.shadowColor = layer.color; // ambient shadow tinted to the backdrop, then a tight black one
  ctx.shadowBlur = layer.blur; // Blur radius in pixels
  ctx.shadowOffsetY = layer.y; // Vertical offset (shadow drops down)
  ctx.fill(); // Shadow is applied to this fill
}
ctx.restore();
```

The window gets two shadows: a wide, soft ambient one and a tight contact shadow that seats its edge. This canvas `shadowBlur` path is the fallback. Normally `fillFrameBackground` has already blended both shadows into the backdrop pixels, and this function only fills the window material.

Key points:

- Shadow properties must be set **before** `fill()` or `stroke()`
- Shadows apply to **everything** drawn while active — use `save()/restore()` to scope them
- `shadowOffsetX`/`shadowOffsetY` shift the shadow position
- `shadowBlur` controls the softness

---

## 10. Text

### Setting font

```ts
ctx.font = `500 ${fontSize}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
```

Format: `[weight] [size]px [family]`. Same syntax as CSS `font` shorthand.

### Drawing text

```ts
ctx.fillStyle = palette.text;
ctx.textBaseline = 'middle'; // Vertical anchor: top | middle | bottom | alphabetic
ctx.textAlign = 'left'; // Horizontal anchor: left | center | right
ctx.fillText(text, x, y); // Draw filled text at (x, y)
```

`textBaseline` and `textAlign` control where the anchor point `(x, y)` sits relative to the text:

- `textBaseline: 'middle'` + `textAlign: 'left'` → text starts at (x, y) and y is vertically centered

### Measuring text

```ts
const metrics = ctx.measureText(text);
const width = metrics.width; // How wide the text would be in pixels
```

This is crucial for truncation and layout. The project uses it in two ways:

**1. Address truncation in the frame renderer:**

```ts
// browserChrome.ts — truncating the address text to fit the pill
export const truncateText = (ctx, text, maxWidth) => {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0) {
    const candidate = `${text.slice(0, end).trimEnd()}${ELLIPSIS}`; // ELLIPSIS is '…'
    if (ctx.measureText(candidate).width <= maxWidth) return candidate;
    end -= 1;
  }
  return '';
};
```

**2. Text wrapping in the editor:**

```ts
// textMeasure.ts — Word wrap algorithm
function wrapTextLine(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine); // Line is full, start new one
      currentLine = word;
    } else {
      currentLine = testLine; // Still fits, keep adding
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}
```

---

## 11. Images — drawImage()

### Basic usage

```ts
ctx.drawImage(source, x, y, width, height);
```

Draws an image (HTMLImageElement, HTMLCanvasElement, ImageBitmap, etc.) at the given position and size.

### Compositing screenshots into the frame:

```ts
// render.ts — Step 8: the screenshot, 1:1 at an integer position
ctx.drawImage(source, imageX, imageY, imageWidth, imageHeight);
```

`imageWidth` and `imageHeight` equal the source size unless the whole layout was scaled down to fit the canvas limits. The renderer never shrinks the screenshot to fit a stroke or a gutter: even a 1-3 px resize resamples every pixel and makes framed exports visibly softer than raw ones. For an inset window the same call runs inside a clip, so the page gets its own smaller corner radius:

```ts
ctx.save();
drawRoundedRectPath(ctx, imageX, imageY, imageWidth, imageHeight, scaledInnerRadius);
ctx.clip();
ctx.drawImage(source, imageX, imageY, imageWidth, imageHeight);
ctx.restore();
```

### Scaling for previews:

```ts
// imageSources.ts — Creating a thumbnail
const previewScale = Math.min(1, maxWidth / Math.max(1, imageSize.width));
previewCanvas.width = Math.round(imageSize.width * previewScale);
previewCanvas.height = Math.round(imageSize.height * previewScale);
previewContext.drawImage(source, 0, 0, previewCanvas.width, previewCanvas.height);
```

When you specify a smaller width/height than the source, canvas automatically downscales the image.

### Drawing canvas onto canvas:

```ts
// exportComposer.ts — Copying one canvas to another
ctx.drawImage(sourceCanvas, 0, 0);
```

A canvas can be a source for `drawImage`. This is how the editor's Konva stage gets composited into the frame — the stage is exported to a canvas, then drawn onto the frame canvas.

---

## 12. Clipping

Clipping restricts all future drawing to a specific region. Anything drawn outside the clip region is invisible.

```ts
// render.ts — Step 3: Clip to the window shape
ctx.save();
drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
ctx.clip();

// Everything drawn after this is clipped to the rounded rectangle:
// - Toolbar, navigation glyphs and address pill
// - Source image
// All automatically get rounded corners at the window edges!

ctx.restore(); // Remove the clip
```

This is how the screenshot gets rounded corners at the bottom of a flat window — the clip region is the rounded rectangle window, so any part of the image that extends past the rounded corners is simply not rendered.

**Without clipping**, you'd have to manually calculate and mask every corner. With clipping, you set it once and every subsequent draw operation respects it.

---

## 13. State Management — save() and restore()

Canvas state includes: fillStyle, strokeStyle, lineWidth, font, textAlign, shadowColor, shadowBlur, globalAlpha, clipping region, and transforms.

`save()` pushes the current state onto a stack. `restore()` pops it back.

```ts
// Pattern (as in background.ts — drawFrameCardShadow()): scoped shadow rendering
ctx.save(); // Save clean state
ctx.shadowColor = 'rgba(...)'; // Set shadow (only needed here)
ctx.shadowBlur = 24;
ctx.fill(); // Draw with shadow
ctx.restore(); // Shadow properties are gone

// Next draw has no shadow — clean state restored
```

### Why this matters:

Without save/restore, setting `shadowBlur` would make **every subsequent draw** have a shadow. Same with clipping — once you call `ctx.clip()`, everything is clipped until you restore.

The project uses this pattern consistently:

```ts
// Pattern: scoped drawing
ctx.save();
// Set specific properties
// Draw something
ctx.restore();
// Properties are reset
```

The watermark renderer shows this clearly:

```ts
// watermark.ts — renderRawWatermark()
ctx.save();
ctx.font = `600 ${fontSize}px ...`;
// ... draw the badge and text ...
ctx.restore();
// Font and other properties are back to what they were before
```

---

## 14. Transparency — globalAlpha

`globalAlpha` controls the opacity of everything drawn after it.

```ts
// watermark.ts — drawFrameWatermark(): ink and alpha come from the pixels under the text
const ink = pickWatermarkInk(samples);
if (!ink.needsBacking) {
  ctx.fillStyle = ink.color;
  ctx.globalAlpha = ink.alpha;
}
ctx.fillText(RAW_WATERMARK_TEXT, left, baseline);
ctx.restore(); // restores globalAlpha too
```

The framed watermark is footer text centred under the window. `readBackdropExtremes` reads the darkest and lightest pixels under the text box with `getImageData`, and `pickWatermarkInk` picks white or near-black ink and an alpha that reaches a 4.5:1 contrast ratio over both. If no ink does, or the padding is too thin, the text goes on the dark badge that `renderRawWatermark` draws instead.

Unlike CSS opacity, `globalAlpha` is **stateful** — you must reset it manually (or use save/restore, as above).

---

## 15. OffscreenCanvas

`OffscreenCanvas` is canvas without the DOM. It's used in service workers (background scripts) where `document` doesn't exist.

```ts
// background/capture/framing.ts — Background frame rendering
if (typeof OffscreenCanvas === 'undefined') {
  throw new Error('Offscreen framing is not supported');
}

const canvas = new OffscreenCanvas(layout.canvasWidth, layout.canvasHeight);
const ctx = canvas.getContext('2d');

renderFrame({ ctx, source: sourceBitmap, ... });

// Export: OffscreenCanvas uses convertToBlob() instead of toBlob()
const blob = await canvas.convertToBlob({ type: mime, quality });
```

### Key differences from DOM canvas:

| Feature      | DOM Canvas                         | OffscreenCanvas                     |
| ------------ | ---------------------------------- | ----------------------------------- |
| Creation     | `document.createElement('canvas')` | `new OffscreenCanvas(w, h)`         |
| Environment  | Browser page                       | Anywhere (workers, page)            |
| Export       | `canvas.toBlob()` (callback)       | `canvas.convertToBlob()` (Promise)  |
| Image source | HTMLImageElement                   | ImageBitmap (`createImageBitmap()`) |

The project's `Frame2DContext` type union makes the rendering code work with both:

```ts
type Frame2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
```

---

## 16. Canvas as a Measurement Tool

Canvas doesn't have to be used for drawing. `measureText()` works on invisible canvases — making canvas a text measurement tool.

```ts
// textMeasure.ts — Singleton measurement canvas
let measureCanvas: HTMLCanvasElement | null = null;
let measureContext: CanvasRenderingContext2D | null = null;

function getContext() {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas'); // Never added to DOM
    measureContext = measureCanvas.getContext('2d');
  }
  return measureContext;
}

// Usage: measure text without drawing anything
export function measureText(text, fontSize, fontFamily, maxWidth = null, fontWeight = 'normal') {
  const ctx = getContext();
  ctx.font = toCanvasFont(fontSize, fontFamily, fontWeight);
  // ... ctx.measureText(line).width for each line, wrapping at maxWidth when set
}
```

This is a common pattern. The canvas is created once and reused — it's never visible, never sized, never rendered. It's purely a measurement instrument.

---

## 17. Exporting Canvas Content

### toBlob — DOM canvas → Blob

```ts
// imageSources.ts
export const canvasToBlob = (canvas, mime, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Canvas export produced no blob'));
        else resolve(blob);
      },
      mime,
      quality
    ); // mime: 'image/png' | 'image/jpeg' | 'image/webp'
  }); // quality: 0-1 (for jpeg/webp)
```

### convertToBlob — OffscreenCanvas → Blob

```ts
// background/capture/framing.ts
const blob = await canvas.convertToBlob({ type: mime, quality: 0.9 });
```

### Stitching — toBlob on the combined canvas

```ts
// background/capture/stitching.ts — Screenshot stitching
const combinedBlob = await new Promise<Blob>((resolve, reject) => {
  state.canvas.toBlob(
    (blob) => (blob ? resolve(blob) : reject(new Error('Canvas export returned an empty blob'))),
    `image/${format}`,
    0.95
  );
});
```

`toDataURL()` would return a base64 string about a third larger than the image; a Blob avoids that copy, so the project does not use `toDataURL` anywhere.

### Blob → Object URL (for display)

```ts
// imageSources.ts
const blob = await canvasToBlob(previewCanvas, 'image/png');
const url = URL.createObjectURL(blob); // "blob:http://..." — usable as img src
```

---

## 18. Memory Cleanup

Canvas elements hold pixel buffers in GPU/RAM. Large canvases (especially at 2-3x scale) can consume significant memory.

### The cleanup pattern:

```ts
// exportComposer.ts
const canvas = document.createElement('canvas');
canvas.width = layout.canvasWidth;
canvas.height = layout.canvasHeight;

try {
  // ... use the canvas ...
  return await canvasToBlob(canvas, mime, quality);
} finally {
  canvas.width = 0; // Release the pixel buffer
  canvas.height = 0; // Setting to 0 frees the memory immediately
}
```

Setting `width` or `height` to 0 deallocates the backing pixel buffer. This is important when creating temporary canvases for export — without cleanup, each export would leak memory until garbage collection.

### ImageBitmap cleanup:

```ts
// background/capture/framing.ts
const sourceBitmap = await createImageBitmap(sourceBlob);
try {
  // ... use the bitmap ...
} finally {
  sourceBitmap.close(); // Release the bitmap memory
}
```

### Object URL cleanup:

```ts
// imageSources.ts
URL.revokeObjectURL(snapshot.objectUrl); // Free the blob reference
URL.revokeObjectURL(snapshot.previewUrl);
```

---

## 19. Konva.js — Canvas Abstraction

The annotation editor uses **Konva.js** (via `react-konva`), which wraps Canvas 2D in a scene-graph model — similar to how React wraps the DOM.

Instead of imperative `ctx.beginPath(); ctx.moveTo()...`, you declare shapes:

```tsx
// Illustrative; the real tree is in EditorStage.tsx (an image layer and an annotation layer)
<Stage width={width} height={height}>
  <Layer>
    <Image image={img} filters={[Konva.Filters.Blur]} blurRadius={10} />
    <Rect x={10} y={10} width={100} height={50} fill="red" />
    <Circle x={200} y={200} radius={30} fill="blue" />
    <Line points={[0, 0, 100, 100]} stroke="black" strokeWidth={2} />
    <Text text="Hello" fontSize={16} fill="white" />
  </Layer>
</Stage>
```

### Custom drawing with sceneFunc

When Konva's built-in shapes aren't enough, `sceneFunc` gives you raw canvas access:

```tsx
// stage/shapes/CurvedArrowShape.tsx — Diamond indicator on curve arrows
<Shape
  sceneFunc={(context, shapeNode) => {
    const s = 3;
    context.beginPath();
    context.moveTo(0, -s);
    context.lineTo(s, 0);
    context.lineTo(0, s);
    context.lineTo(-s, 0);
    context.closePath();
    context.fillStrokeShape(shapeNode); // Konva-specific: applies shape's fill/stroke
  }}
  fill={shape.color}
/>
```

### Exporting Konva to canvas:

```ts
// utils/exportRender.ts — only the annotation layer is rendered; the image is drawn separately
const overlay = layer.toCanvas({
  x: 0,
  y: 0,
  width: plan.stageClipWidth,
  height: plan.stageClipHeight,
  pixelRatio: plan.pixelRatio,
});
// Returns an HTMLCanvasElement — can be fed into drawImage() or exported
```

---

## 20. Real-World Pipeline: How a Framed Screenshot is Built

Here's the complete journey of a screenshot in this project:

### Step 1: Capture

The browser's `chrome.debugger` API captures the visible tab as a base64 PNG.

### Step 2: Stitch (full-page only)

For full-page captures, multiple screenshots are stitched together on a canvas:

```
Tile 1  →  ┌─────────┐
Tile 2  →  │  Canvas  │  (drawImage each tile at calculated Y offsets)
Tile 3  →  └─────────┘
             → toBlob() → Blob
```

### Step 3: Edit (optional)

The user draws on the screenshot using Konva.js shapes. The Konva stage is exported to a canvas via `toCanvas()`.

### Step 4: Frame

The canvas goes through `renderFrame()`, which runs ten steps in `render.ts`:

- **Step 1:** paint the backdrop (a mesh gradient or the user's colours), with both window shadows blended into its pixels when possible.
- **Step 2:** fill the window material, plus the canvas shadows if step 1 could not paint them.
- **Step 3:** clip to the rounded window.
- **Steps 4-7:** draw the toolbar. Lay out the address pill, draw the navigation and menu glyphs, fill the pill, then draw the padlock and address text.
- **Step 8:** draw the screenshot 1:1 at an integer position (an inset window clips it to its own radius and outlines it).
- **Step 9:** stroke the window outline.
- **Step 10:** draw the watermark.

```
┌──────────────────────────────────────────┐
│           Mesh backdrop (step 1)         │  ← per-pixel bands, putImageData
│  ┌────────────────────────────────────┐  │
│  │  <  >  o    ( padlock domain )  :  │  │  ← toolbar: glyph paths, address pill
│  │                                    │  │     and text (steps 4-7)
│  │  ┌──────────────────────────────┐  │  │
│  │  │                              │  │  │
│  │  │         Source Image         │  │  │  ← drawImage 1:1 (step 8)
│  │  │                              │  │  │
│  │  └──────────────────────────────┘  │  │  ← inset gutter (flat: page fills window)
│  └────────────────────────────────────┘  │  ← window outline (step 9)
│     ambient + contact shadows (1-2)      │
│           Captured with LaQta            │  ← footer watermark (step 10)
└──────────────────────────────────────────┘
```

### Step 5: Export

The final canvas is converted to a blob and downloaded:

```
canvas → toBlob('image/png') → Blob → chrome.downloads.download()
```

### Two render paths:

| Path                   | Environment    | Canvas Type         | Image Source        |
| ---------------------- | -------------- | ------------------- | ------------------- |
| Background (main flow) | Service worker | `OffscreenCanvas`   | `ImageBitmap`       |
| Editor export          | Browser page   | `HTMLCanvasElement` | `HTMLCanvasElement` |

Both paths call the same `renderFrame()` function — the `Frame2DContext` type union makes this seamless.
