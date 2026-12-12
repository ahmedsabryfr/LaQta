// A small copy of the image with the visible area outlined. Click or drag in it to move the view.
import { useRef } from 'react';
import type { PointerEvent } from 'react';

interface MinimapProps {
  previewUrl: string;
  minimapWidth: number;
  minimapHeight: number;
  minimapViewportBox: { x: number; y: number; width: number; height: number };
  /** Centres the view on a point of the minimap, in minimap pixels. */
  onNavigate: (x: number, y: number) => void;
}

const Minimap = ({
  previewUrl,
  minimapWidth,
  minimapHeight,
  minimapViewportBox,
  onNavigate,
}: MinimapProps) => {
  const surfaceRef = useRef<HTMLDivElement>(null);

  const navigateTo = (event: PointerEvent<HTMLDivElement>) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    onNavigate(event.clientX - rect.left, event.clientY - rect.top);
  };

  return (
    <div className="pointer-events-auto rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900/95">
      <div
        ref={surfaceRef}
        className="relative cursor-pointer touch-none select-none"
        style={{ width: minimapWidth, height: minimapHeight }}
        role="img"
        aria-label="Minimap: click or drag to move the view"
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          navigateTo(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) navigateTo(event);
        }}
      >
        <img
          src={previewUrl}
          alt=""
          draggable={false}
          className="h-full w-full rounded-md object-contain"
        />
        <div
          className="pointer-events-none absolute rounded border-2 border-indigo-500 bg-indigo-400/15"
          style={{
            left: minimapViewportBox.x,
            top: minimapViewportBox.y,
            width: minimapViewportBox.width,
            height: minimapViewportBox.height,
          }}
        />
      </div>
    </div>
  );
};

export default Minimap;
