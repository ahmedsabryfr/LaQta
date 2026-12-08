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

Frame code lives in `src/shared/frame/`: `layout.ts` (sizing math), `browserChrome.ts` (tab strip), `background.ts` (backdrop and card shadow), `watermark.ts`, `render.ts` (`renderFrame`), with `src/shared/frameRenderer.ts` as the re-exporting entry point. Snippet labels below that say `frameRenderer.ts` refer to this module group.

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
// frameRenderer.ts — Step 1: Background fill
ctx.fillStyle = background.backgroundColorA;
ctx.fillRect(0, 0, canvasWidth, canvasHeight);
```

`fillRect(x, y, width, height)` fills a rectangle immediately. No `beginPath()` needed.

### Used in this project for:

- Filling the entire canvas background
- Drawing the tab bar strip behind tabs
- Connecting the active tab to the content area below it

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

### Real example — Drawing the × close button:

```ts
// frameRenderer.ts — Close button on the tab
ctx.strokeStyle = theme.tabCloseIcon;
ctx.lineWidth = Math.max(1, scaledStrokeWidth * 0.8);
ctx.lineCap = 'round';
ctx.beginPath();
// First diagonal: top-left → bottom-right
ctx.moveTo(closeX - closeHalfSize, tabCenterY - closeHalfSize);
ctx.lineTo(closeX + closeHalfSize, tabCenterY + closeHalfSize);
// Second diagonal: top-right → bottom-left (moveTo starts a new sub-path)
ctx.moveTo(closeX + closeHalfSize, tabCenterY - closeHalfSize);
ctx.lineTo(closeX - closeHalfSize, tabCenterY + closeHalfSize);
ctx.stroke();
```

Key detail: `moveTo` inside a path starts a **new sub-path** without connecting to the previous point. This lets you draw the two separate diagonal lines of the × in a single `beginPath/stroke` pair.

### Real example — Drawing the + button:

```ts
// frameRenderer.ts — New tab button
ctx.beginPath();
ctx.moveTo(plusX - plusSize, tabCenterY); // horizontal line
ctx.lineTo(plusX + plusSize, tabCenterY);
ctx.moveTo(plusX, tabCenterY - plusSize); // vertical line
ctx.lineTo(plusX, tabCenterY + plusSize);
ctx.stroke();
```

Same technique — two perpendicular lines in one stroke call.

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
// frameRenderer.ts — drawRoundedRectPath()
ctx.beginPath();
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

### Real example — Chrome tab with rounded top:

```ts
// frameRenderer.ts — drawChromeTabPath()
const r = Math.min(curveRadius, width / 2, height / 2);
const bottomY = y + height;
ctx.beginPath();
ctx.moveTo(x, bottomY); // Bottom-left (flat)
ctx.lineTo(x, y + r); // Left edge going up
ctx.quadraticCurveTo(x, y, x + r, y); // Top-left rounded corner
ctx.lineTo(x + width - r, y); // Top edge
ctx.quadraticCurveTo(x + width, y, x + width, y + r); // Top-right rounded corner
ctx.lineTo(x + width, bottomY); // Right edge going down
ctx.closePath();
```

Flat bottom, rounded top — creating the tab shape.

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
ctx.strokeStyle = theme.cardStroke;
ctx.lineWidth = Math.max(1, scaledStrokeWidth); // How thick
ctx.lineCap = 'round'; // Line end style: butt | round | square
ctx.stroke(); // Strokes the current path
```

### Important: stroke is centered on the path

When you stroke a path, the line is drawn **centered** on the path — half inside, half outside. This is why the content inset fix was needed:

```ts
// The border stroke sits half-inside the card edge.
// Without inset, the content pixels fight with the border pixels.
const inset = Math.max(FRAME_STROKE_WIDTH_MIN, scaledStrokeWidth);
ctx.drawImage(
  source,
  cardX + inset,
  cardY + scaledTopBarHeight,
  sourceWidth * downScale - inset * 2,
  sourceHeight * downScale - inset
);
```

---

## 8. Gradients

### createLinearGradient

```ts
// frameRenderer.ts — Step 1: Gradient background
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

---

## 9. Shadows

Canvas can apply shadows to any filled shape.

```ts
// frameRenderer.ts — Step 2: Card shadow
ctx.save();
drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
ctx.shadowColor = preset.shadowColor; // e.g., 'rgba(2, 6, 23, 0.62)'
ctx.shadowBlur = scaledShadowBlur; // Blur radius in pixels
ctx.shadowOffsetY = scaledShadowOffsetY; // Vertical offset (shadow drops down)
ctx.fillStyle = theme.cardSurface;
ctx.fill(); // Shadow is applied to this fill
ctx.restore();
```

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
ctx.fillStyle = theme.barText;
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

**1. Title truncation in the frame renderer:**

```ts
// frameRenderer.ts
const truncateText = (ctx, text, maxWidth) => {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0) {
    const candidate = `${text.slice(0, end)}...`;
    if (ctx.measureText(candidate).width <= maxWidth) return candidate;
    end -= 1;
  }
  return '...';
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
// frameRenderer.ts — Drawing the captured screenshot
ctx.drawImage(
  source,
  cardX + inset, // X position (inset from card edge)
  cardY + scaledTopBarHeight, // Y position (below tab bar)
  sourceWidth * downScale - inset * 2, // Width (slightly narrower than card)
  sourceHeight * downScale - inset // Height (slightly shorter)
);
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
// frameRenderer.ts — Step 3: Clip to card shape
ctx.save();
drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, scaledRadius);
ctx.clip();

// Everything drawn after this is clipped to the rounded rectangle:
// - Tab bar strip
// - Tab shape
// - Tab content (favicon, title, close button)
// - Source image
// All automatically get rounded corners at the card edges!

ctx.restore(); // Remove the clip
```

This is how the screenshot gets rounded corners at the bottom — the clip region is the rounded rectangle card, so any part of the image that extends past the rounded corners is simply not rendered.

**Without clipping**, you'd have to manually calculate and mask every corner. With clipping, you set it once and every subsequent draw operation respects it.

---

## 13. State Management — save() and restore()

Canvas state includes: fillStyle, strokeStyle, lineWidth, font, textAlign, shadowColor, shadowBlur, globalAlpha, clipping region, and transforms.

`save()` pushes the current state onto a stack. `restore()` pops it back.

```ts
// frameRenderer.ts — Scoped shadow rendering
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
// frameRenderer.ts — renderRawWatermark()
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
// frameRenderer.ts — Watermark at 72% opacity
ctx.globalAlpha = 0.72;
ctx.fillText(RAW_WATERMARK_TEXT, ...);
ctx.globalAlpha = 1;  // Reset to fully opaque
```

Unlike CSS opacity, `globalAlpha` is **stateful** — you must reset it manually (or use save/restore).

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
export function getTextWidth(text, fontSize, fontFamily) {
  const ctx = getContext();
  ctx.font = `${fontSize}px ${fontFamily}`;
  return ctx.measureText(text).width;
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

### toDataURL — Canvas → base64 string

```ts
// background/capture/stitching.ts — Screenshot stitching
const dataUrl = canvas.toDataURL(`image/${format}`, quality);
// Returns: "data:image/png;base64,iVBORw0KGgo..."
```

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
// EditorStage.tsx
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
// EditorStage.tsx — Diamond indicator on curve arrows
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
// useExportActions.ts
const canvas = stageRef.current.toCanvas({ pixelRatio: 2 });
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
             → toDataURL() → base64
```

### Step 3: Edit (optional)

The user draws on the screenshot using Konva.js shapes. The Konva stage is exported to a canvas via `toCanvas()`.

### Step 4: Frame

The canvas goes through `renderFrame()`:

```
┌─────────────────────────────────────────┐
│           Gradient Background           │  ← fillRect with gradient
│  ┌───────────────────────────────────┐  │
│  │████████ Tab Bar ██████████████████│  │  ← fillRect (tab bar bg)
│  │ ┌──────────┐                      │  │  ← drawChromeTabPath + fill
│  │ │ ● Title ×│  +                   │  │  ← arc, fillText, lineTo
│  ├─┴──────────┴──────────────────────┤  │  ← stroke (split border)
│  │                                   │  │
│  │         Source Image              │  │  ← drawImage (inset)
│  │                                   │  │
│  │                    Captured with  │  │  ← fillText (watermark)
│  └───────────────────────────────────┘  │  ← stroke (card border)
│         ↑ shadow (shadowBlur/Color)     │
└─────────────────────────────────────────┘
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
