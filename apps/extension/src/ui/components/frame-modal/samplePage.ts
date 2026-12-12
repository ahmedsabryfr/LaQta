// A neutral sample web page for the frame preview: drawn once, then framed by the real renderer.

/** CSS size of the sample page; the preview frames it as a 1280x800 capture. */
export const SAMPLE_PAGE_CSS_WIDTH = 1280;
export const SAMPLE_PAGE_CSS_HEIGHT = 760;

type Ctx = CanvasRenderingContext2D;

const roundRect = (
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
};

/** Draws the sample page at `density` image pixels per CSS pixel and returns its canvas. */
export const drawSamplePage = (density: number): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(SAMPLE_PAGE_CSS_WIDTH * density);
  canvas.height = Math.round(SAMPLE_PAGE_CSS_HEIGHT * density);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(density, density);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SAMPLE_PAGE_CSS_WIDTH, SAMPLE_PAGE_CSS_HEIGHT);

  // Navigation bar
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, SAMPLE_PAGE_CSS_WIDTH, 72);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 71, SAMPLE_PAGE_CSS_WIDTH, 1);
  roundRect(ctx, 64, 24, 24, 24, 7, '#6366f1');
  roundRect(ctx, 100, 30, 96, 12, 6, '#334155');
  [760, 860, 960].forEach((x) => roundRect(ctx, x, 31, 72, 10, 5, '#94a3b8'));
  roundRect(ctx, 1080, 20, 136, 32, 16, '#0f172a');

  // Hero copy
  roundRect(ctx, 64, 156, 470, 34, 10, '#0f172a');
  roundRect(ctx, 64, 204, 380, 34, 10, '#0f172a');
  [272, 296, 320].forEach((y, i) => roundRect(ctx, 64, y, [500, 460, 330][i], 12, 6, '#94a3b8'));
  roundRect(ctx, 64, 372, 156, 44, 22, '#4f46e5');
  roundRect(ctx, 236, 372, 132, 44, 22, '#e2e8f0');

  // Hero picture
  const picture = ctx.createLinearGradient(640, 128, 1216, 456);
  picture.addColorStop(0, '#e0e7ff');
  picture.addColorStop(1, '#fce7f3');
  roundRect(ctx, 640, 128, 576, 328, 18, '#e0e7ff');
  ctx.fillStyle = picture;
  ctx.beginPath();
  ctx.roundRect(640, 128, 576, 328, 18);
  ctx.fill();
  roundRect(ctx, 688, 176, 220, 140, 12, '#ffffff');
  roundRect(ctx, 932, 236, 236, 172, 12, '#ffffff');
  roundRect(ctx, 708, 200, 120, 12, 6, '#c7d2fe');
  roundRect(ctx, 708, 224, 170, 10, 5, '#e2e8f0');
  roundRect(ctx, 952, 260, 140, 12, 6, '#fbcfe8');
  roundRect(ctx, 952, 284, 190, 10, 5, '#e2e8f0');

  // Cards
  [64, 448, 832].forEach((x) => {
    roundRect(ctx, x, 520, 384 - 32, 180, 16, '#f1f5f9');
    roundRect(ctx, x + 24, 548, 40, 40, 10, '#c7d2fe');
    roundRect(ctx, x + 24, 608, 200, 14, 7, '#334155');
    roundRect(ctx, x + 24, 636, 280, 10, 5, '#94a3b8');
    roundRect(ctx, x + 24, 656, 240, 10, 5, '#94a3b8');
  });

  return canvas;
};
