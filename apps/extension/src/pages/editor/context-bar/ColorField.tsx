// Colour swatches, the saved palette, a custom colour picker and the eyedropper.
import { Pipette, Plus, X } from 'lucide-react';
import useEditorSettingsStore from '../store/editorSettingsStore';
import { PALETTE_MAX, canAddPaletteColor } from '../utils/palette';

interface ColorFieldProps {
  color: string;
  /** The selected shapes have different colours: no swatch shows as picked. */
  mixed?: boolean;
  swatches: readonly string[];
  isSampling: boolean;
  onChange: (color: string) => void;
  onStartSampling: () => void;
}

const ColorField = ({
  color,
  mixed = false,
  swatches,
  isSampling,
  onChange,
  onStartSampling,
}: ColorFieldProps) => {
  const current = color.toLowerCase();
  const palette = useEditorSettingsStore((state) => state.palette);
  const addPaletteColor = useEditorSettingsStore((state) => state.addPaletteColor);
  const removePaletteColor = useEditorSettingsStore((state) => state.removePaletteColor);
  const canSave = !mixed && canAddPaletteColor(palette, current);
  const saveTitle = mixed
    ? 'Pick one colour to save it'
    : palette.includes(current)
      ? 'This colour is in your palette'
      : palette.length >= PALETTE_MAX
        ? `Your palette is full (${PALETTE_MAX} colours). Remove one to save another.`
        : 'Save this colour to your palette';
  return (
    <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Colour">
      <div className="flex items-center gap-1">
        {swatches.map((swatch) => {
          const isActive = !mixed && current === swatch.toLowerCase();
          return (
            <button
              key={swatch}
              type="button"
              aria-label={`Colour ${swatch}`}
              aria-pressed={isActive}
              title={swatch}
              className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                isActive
                  ? 'border-white ring-2 ring-indigo-500 dark:border-slate-900 dark:ring-indigo-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
              style={{ backgroundColor: swatch }}
              onClick={() => onChange(swatch)}
            />
          );
        })}
      </div>
      <div
        className="flex items-center gap-1 border-l border-slate-200 pl-1.5 dark:border-slate-700"
        role="group"
        aria-label="Your palette"
      >
        {palette.map((swatch) => {
          const isActive = !mixed && current === swatch;
          return (
            <span key={swatch} className="group relative flex">
              <button
                type="button"
                aria-label={`Palette colour ${swatch}`}
                aria-pressed={isActive}
                title={`${swatch} (your palette)`}
                className={`h-5 w-5 rounded-md border transition-transform hover:scale-110 ${
                  isActive
                    ? 'border-white ring-2 ring-indigo-500 dark:border-slate-900 dark:ring-indigo-400'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
                style={{ backgroundColor: swatch }}
                onClick={() => onChange(swatch)}
              />
              <button
                type="button"
                aria-label={`Remove ${swatch} from your palette`}
                title="Remove from your palette"
                className="absolute -top-1.5 -right-1.5 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-700 text-white shadow group-focus-within:flex group-hover:flex focus-visible:flex dark:bg-slate-300 dark:text-slate-900"
                onClick={() => removePaletteColor(swatch)}
              >
                <X className="h-2.5 w-2.5" strokeWidth={3} />
              </button>
            </span>
          );
        })}
        <button
          type="button"
          aria-label="Save this colour to your palette"
          title={saveTitle}
          disabled={!canSave}
          onClick={() => addPaletteColor(current)}
          className="flex h-5 w-5 items-center justify-center rounded-md border border-dashed border-slate-300 text-slate-500 transition-colors hover:border-indigo-400 hover:text-indigo-600 disabled:cursor-default disabled:opacity-40 disabled:hover:border-slate-300 disabled:hover:text-slate-500 dark:border-slate-600 dark:text-slate-400 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
        >
          <Plus className="h-3 w-3" strokeWidth={3} />
        </button>
      </div>
      <label
        className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-md border border-slate-300 dark:border-slate-600"
        title={mixed ? 'Custom colour (the shapes have different colours)' : 'Custom colour'}
        style={
          mixed
            ? { background: 'conic-gradient(#ef4444, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)' }
            : { backgroundColor: color }
        }
      >
        <span className="sr-only">Custom colour</span>
        <input
          type="color"
          value={current}
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <button
        type="button"
        onClick={onStartSampling}
        aria-label="Pick a colour from the image"
        aria-pressed={isSampling}
        title="Pick a colour from the image"
        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
          isSampling
            ? 'bg-indigo-600 text-white'
            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
        }`}
      >
        <Pipette className="h-4 w-4" />
      </button>
    </div>
  );
};

export default ColorField;
