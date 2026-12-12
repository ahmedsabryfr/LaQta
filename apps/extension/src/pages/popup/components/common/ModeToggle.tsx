import { useState } from 'react';
import useUIStore from '@/store/uiStore';
import { getCaptureMode } from '@/pages/popup/lib/modeUtils';

export default function ModeToggle() {
  const { ui, setCaptureMode } = useUIStore();
  const currentMode = getCaptureMode(ui);
  const isBatchMode = currentMode === 'breakpoint';
  const [showTooltip, setShowTooltip] = useState(false);

  const handleToggle = () => {
    const newMode = isBatchMode ? 'single' : 'breakpoint';
    setCaptureMode(newMode);
  };

  return (
    <div className="flex items-center justify-end gap-3">
      <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tracking-wide">
        Breakpoint Mode
      </span>
      <div className="relative">
        <button
          type="button"
          onClick={handleToggle}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
          onFocus={() => setShowTooltip(true)}
          onBlur={() => setShowTooltip(false)}
          className={`ios-toggle ${isBatchMode ? 'ios-toggle-active' : ''}`}
          aria-checked={isBatchMode}
          role="switch"
          aria-label="Batch capture mode"
        >
          <span className="ios-toggle-thumb" />
        </button>

        {showTooltip && (
          <div className="absolute right-0 bottom-full mb-2 w-64 p-2 bg-slate-800 dark:bg-slate-700 text-white text-xs rounded-lg shadow-lg z-50">
            <div className="font-medium mb-1">
              {isBatchMode ? 'Batch Mode: ON' : 'Batch Mode: OFF'}
            </div>
            <div className="text-slate-300">
              {isBatchMode
                ? 'Captures at all selected breakpoints (Viewport & Full Page only)'
                : 'Captures current viewport only'}
            </div>
            <div className="absolute right-3 top-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-slate-800 dark:border-t-slate-700" />
          </div>
        )}
      </div>
    </div>
  );
}
