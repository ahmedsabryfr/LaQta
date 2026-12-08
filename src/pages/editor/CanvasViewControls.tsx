// Zoom readout and controls in the canvas corner, with the minimap toggle above them. They sit
// outside the Konva stage, so they never reach an export.
import { Map as MapIcon, Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ZoomControls } from './hooks/useZoomControls';

interface CanvasViewControlsProps {
  zoom: ZoomControls;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  minimap: ReactNode;
}

const buttonClass =
  'flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40';
const idleClass =
  'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white';
const activeClass = 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200';

const CanvasViewControls = ({
  zoom,
  showMinimap,
  onToggleMinimap,
  minimap,
}: CanvasViewControlsProps) => (
  <div className="pointer-events-none absolute right-4 bottom-4 z-20 flex flex-col items-end gap-2">
    {minimap}
    <div
      role="toolbar"
      aria-label="Zoom"
      className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
    >
      <button
        type="button"
        className={`${buttonClass} ${idleClass}`}
        onClick={zoom.zoomOut}
        disabled={!zoom.canZoomOut}
        aria-label="Zoom out"
        title="Zoom out (Ctrl/Cmd + −)"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span
        className="w-12 text-center text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200"
        aria-live="polite"
        title="Zoom: 100% shows one image pixel per screen pixel"
      >
        {zoom.zoomPercent}%
      </span>
      <button
        type="button"
        className={`${buttonClass} ${idleClass}`}
        onClick={zoom.zoomIn}
        disabled={!zoom.canZoomIn}
        aria-label="Zoom in"
        title="Zoom in (Ctrl/Cmd + +)"
      >
        <Plus className="h-4 w-4" />
      </button>
      <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
      <button
        type="button"
        className={`${buttonClass} ${zoom.isFit ? activeClass : idleClass}`}
        onClick={zoom.zoomToFit}
        aria-pressed={zoom.isFit}
        title="Fit to the window (Shift + 1)"
      >
        Fit
      </button>
      <button
        type="button"
        className={`${buttonClass} ${zoom.isOneToOne ? activeClass : idleClass}`}
        onClick={zoom.zoomToActualSize}
        aria-pressed={zoom.isOneToOne}
        title={
          zoom.oneToOneAvailable
            ? 'Actual pixels: one image pixel per screen pixel (Ctrl/Cmd + 0)'
            : 'This image is too large to show at 1:1; zooms as far as it can'
        }
      >
        1:1
      </button>
      <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
      <button
        type="button"
        className={`${buttonClass} ${showMinimap ? activeClass : idleClass}`}
        onClick={onToggleMinimap}
        aria-pressed={showMinimap}
        aria-label="Minimap"
        title={showMinimap ? 'Hide the minimap' : 'Show the minimap'}
      >
        <MapIcon className="h-4 w-4" />
      </button>
    </div>
  </div>
);

export default CanvasViewControls;
