import React from 'react';
import type { ColorSamplerPreview } from '@/types/annotation';

interface ColorSamplerMagnifierProps {
  preview: ColorSamplerPreview | null;
}

const PIXEL_SIZE = 12;
const GRID_SIZE = 9;
const CANVAS_SIZE = PIXEL_SIZE * GRID_SIZE;

const ColorSamplerMagnifier: React.FC<ColorSamplerMagnifierProps> = ({ preview }) => {
  if (!preview) return null;

  const { pixels, clientX, clientY, hex, alpha } = preview;
  const centerIndex = Math.floor(GRID_SIZE / 2);

  // Position the magnifier away from the cursor and viewport edges
  const offsetX = 24;
  const offsetY = -CANVAS_SIZE - 24;
  let left = clientX + offsetX;
  let top = clientY + offsetY;

  // Simple boundary adjustments (viewport size is not directly available here,
  // but placing below/above based on vertical position is a reasonable heuristic)
  if (typeof window !== 'undefined') {
    if (left + CANVAS_SIZE + 16 > window.innerWidth) {
      left = clientX - CANVAS_SIZE - offsetX;
    }
    if (top < 16) {
      top = clientY + 24;
    }
  }

  return (
    <div
      className="fixed z-50 pointer-events-none flex flex-col items-center gap-1"
      style={{ left, top }}
    >
      <div
        className="rounded-lg shadow-xl border-2 border-white bg-white overflow-hidden"
        style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}
      >
        <canvas
          ref={(canvas) => {
            if (!canvas || !pixels) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            canvas.width = GRID_SIZE;
            canvas.height = GRID_SIZE;

            // Draw nearest-neighbor scaled pixels
            for (let py = 0; py < GRID_SIZE; py++) {
              for (let px = 0; px < GRID_SIZE; px++) {
                const srcX = px;
                const srcY = py;
                if (srcX >= 0 && srcX < pixels.width && srcY >= 0 && srcY < pixels.height) {
                  const i = (srcY * pixels.width + srcX) * 4;
                  ctx.fillStyle = `rgba(${pixels.data[i]}, ${pixels.data[i + 1]}, ${pixels.data[i + 2]}, ${pixels.data[i + 3] / 255})`;
                } else {
                  ctx.fillStyle = 'rgba(200,200,200,0.3)';
                }
                ctx.fillRect(px, py, 1, 1);
              }
            }

            // Mark center pixel
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 0.15;
            ctx.strokeRect(centerIndex - 0.5, centerIndex - 0.5, 2, 2);
          }}
          style={{
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            imageRendering: 'pixelated',
          }}
        />
      </div>
      <div className="px-2 py-1 rounded-md bg-slate-900 text-white text-[10px] font-mono shadow-lg border border-slate-700">
        <span className="font-semibold">{hex}</span>
        <span className="text-slate-400 ml-1">A{Math.round(alpha / 2.55)}%</span>
      </div>
    </div>
  );
};

export default ColorSamplerMagnifier;
