import { Collapsible } from './common';
import useSettingsStore from '@/store/settingsStore';
import useUIStore from '@/store/uiStore';
import type { BreakpointSource } from '@/types/settings';
import { getBreakpointSource } from '@/pages/popup/lib/modeUtils';

// Breakpoint definitions by source
const breakpointsBySource = {
  tailwind: [
    { value: 'sm', label: 'SM', width: 640, height: 800 },
    { value: 'md', label: 'MD', width: 768, height: 800 },
    { value: 'lg', label: 'LG', width: 1024, height: 800 },
    { value: 'xl', label: 'XL', width: 1280, height: 800 },
    { value: '2xl', label: '2XL', width: 1536, height: 800 },
  ],
  bootstrap: [
    { value: 'sm', label: 'SM', width: 576, height: 800 },
    { value: 'md', label: 'MD', width: 768, height: 800 },
    { value: 'lg', label: 'LG', width: 992, height: 800 },
    { value: 'xl', label: 'XL', width: 1200, height: 800 },
    { value: 'xxl', label: 'XXL', width: 1400, height: 800 },
  ],
  custom: [
    { value: '768x1024', label: '768 × 1024', width: 768, height: 1024, suffix: 'tablet' },
    { value: '1280x800', label: '1280 × 800', width: 1280, height: 800, suffix: 'laptop' },
    { value: '1440x900', label: '1440 × 900', width: 1440, height: 900, suffix: 'desktop' },
    { value: '1920x1080', label: '1920 × 1080', width: 1920, height: 1080, suffix: 'FHD' },
    { value: '2560x1440', label: '2560 × 1440', width: 2560, height: 1440, suffix: 'QHD' },
  ],
};

const sourceLabels: Record<BreakpointSource, string> = {
  tailwind: 'Tailwind',
  bootstrap: 'Bootstrap',
  custom: 'Custom Sizes',
};

export default function BreakpointPanel() {
  const { settings, updateSetting } = useSettingsStore();
  const { ui, setBreakpointSource } = useUIStore();

  const breakpoints = settings.breakpoints || [];
  const selectedCount = breakpoints.length;
  const currentSource = getBreakpointSource(ui);
  const availableBreakpoints = breakpointsBySource[currentSource];

  const handleSourceChange = (source: BreakpointSource) => {
    if (source === currentSource) return;
    setBreakpointSource(source);
    // Source-exclusive behavior: switching source starts with a clean selection.
    updateSetting('breakpoints', []);
  };

  // Toggle a breakpoint
  const toggleBreakpoint = (width: number, height: number) => {
    const exists = breakpoints.some((bp) => bp.width === width && bp.height === height);
    if (exists) {
      updateSetting(
        'breakpoints',
        breakpoints.filter((bp) => !(bp.width === width && bp.height === height))
      );
    } else {
      updateSetting('breakpoints', [...breakpoints, { width, height }]);
    }
  };

  // Check if breakpoint is selected
  const isSelected = (width: number, height: number) =>
    breakpoints.some((bp) => bp.width === width && bp.height === height);

  // Select all from current source
  const selectAll = () => {
    const newBreakpoints = availableBreakpoints.map((bp) => ({
      width: bp.width,
      height: bp.height,
    }));
    updateSetting('breakpoints', newBreakpoints);
  };

  // Clear all
  const clearAll = () => {
    updateSetting('breakpoints', []);
  };

  return (
    <Collapsible title="Breakpoint Setup" badge={`${selectedCount} selected`} defaultOpen={true}>
      <div className="space-y-4">
        {/* Source selector (radio group) */}
        <div className="flex gap-2">
          {(Object.keys(sourceLabels) as BreakpointSource[]).map((source) => (
            <button
              key={source}
              type="button"
              onClick={() => handleSourceChange(source)}
              className={`btn text-xs ${currentSource === source ? 'btn-primary' : 'btn-outline'}`}
            >
              {sourceLabels[source]}
            </button>
          ))}
        </div>

        {/* Breakpoint chips */}
        <div className="flex flex-wrap gap-2">
          {availableBreakpoints.map((bp) => (
            <button
              key={bp.value}
              type="button"
              onClick={() => toggleBreakpoint(bp.width, bp.height)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                isSelected(bp.width, bp.height)
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
              }`}
            >
              {bp.label}
              {'suffix' in bp && <span className="ml-1 opacity-60">({bp.suffix})</span>}
            </button>
          ))}
        </div>

        {/* Select all / Clear buttons */}
        <div className="flex gap-2">
          <button type="button" onClick={selectAll} className="btn btn-outline text-xs">
            Select All
          </button>
          <button type="button" onClick={clearAll} className="btn btn-outline text-xs">
            Clear
          </button>
        </div>

        {/* Selected count indicator */}
        {selectedCount > 0 && (
          <div className="text-xs text-center text-indigo-500 dark:text-indigo-400 font-medium">
            {selectedCount} breakpoint{selectedCount !== 1 ? 's' : ''} will be captured
          </div>
        )}
      </div>
    </Collapsible>
  );
}
