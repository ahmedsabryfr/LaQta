import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react/offline';
import { hslToRgb, rgbToHsl, toHex } from '@/shared/frame/color';
import { parseHexColor } from '@/shared/frame/gradient';
import {
  FRAME_CUSTOM_COLORS_MAX,
  FRAME_CUSTOM_COLORS_MIN,
  FRAME_CUSTOM_SEED_MAX,
  normalizeFrameHexColor,
  type FrameCustomBackground,
} from '@/types/settings';

interface CustomBackgroundEditorProps {
  value: FrameCustomBackground;
  onChange: (next: FrameCustomBackground) => void;
  /** Saved brand colours (the editor's palette); a click puts one into the last-used stop. */
  palette?: readonly string[];
}

const SMALL_BUTTON =
  'inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

/** A new stop that sits apart from the last one: its hue turned by 72 degrees. */
const nextColor = (last: string): string => {
  const rgb = parseHexColor(last) ?? [122, 167, 255];
  const [h, s, l] = rgbToHsl(rgb);
  return toHex(hslToRgb((h + 0.2) % 1, Math.max(0.45, s), Math.min(0.75, Math.max(0.45, l))));
};

/** A different seed every time, in range. */
const reseed = (seed: number): number =>
  (seed + 1 + Math.floor(Math.random() * (FRAME_CUSTOM_SEED_MAX - 1))) %
  (FRAME_CUSTOM_SEED_MAX + 1);

/**
 * Colour stops for the custom background: a native colour picker and a hex field per stop, add
 * and remove buttons (1 to 4 stops) and Shuffle, which re-seeds the layout and keeps the colours.
 */
const CustomBackgroundEditor = ({ value, onChange, palette = [] }: CustomBackgroundEditorProps) => {
  const [drafts, setDrafts] = useState<string[]>(value.colors);
  /** The stop a palette colour goes into: the one last focused. */
  const [activeIndex, setActiveIndex] = useState(0);
  const targetIndex = Math.min(activeIndex, value.colors.length - 1);
  const colorsKey = value.colors.join(',');

  useEffect(() => {
    setDrafts(colorsKey.split(','));
  }, [colorsKey]);

  const setColor = (index: number, color: string) => {
    const colors = value.colors.map((c, i) => (i === index ? color : c));
    onChange({ ...value, colors });
  };

  const handleHexInput = (index: number, text: string) => {
    setDrafts((current) => current.map((d, i) => (i === index ? text : d)));
    const hex = normalizeFrameHexColor(text);
    if (hex && /^#?[0-9a-f]{6}$/i.test(text.trim())) setColor(index, hex);
  };

  const commitHex = (index: number) => {
    const hex = normalizeFrameHexColor(drafts[index]);
    if (hex) setColor(index, hex);
    setDrafts((current) => current.map((d, i) => (i === index ? (hex ?? value.colors[i]) : d)));
  };

  const canAdd = value.colors.length < FRAME_CUSTOM_COLORS_MAX;
  const canRemove = value.colors.length > FRAME_CUSTOM_COLORS_MIN;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div
            id="custom-background-title"
            className="text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            Your colours
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {value.colors.length} of {FRAME_CUSTOM_COLORS_MAX}. Shuffle moves them around.
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...value, seed: reseed(value.seed) })}
          className={SMALL_BUTTON}
        >
          <Icon icon="mdi:shuffle-variant" width="14" height="14" aria-hidden="true" />
          Shuffle
        </button>
      </div>

      <ul
        aria-labelledby="custom-background-title"
        className="mt-2.5 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2"
      >
        {value.colors.map((color, index) => {
          const n = index + 1;
          const draft = drafts[index] ?? color;
          const invalid = normalizeFrameHexColor(draft) === null;
          return (
            <li
              key={index}
              onFocus={() => setActiveIndex(index)}
              className={`flex items-center gap-1.5 rounded-lg border bg-white p-1 focus-within:ring-2 focus-within:ring-indigo-500 dark:bg-slate-900 ${
                invalid
                  ? 'border-red-500 dark:border-red-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              <input
                type="color"
                aria-label={`Colour ${n}`}
                value={color}
                onChange={(event) => setColor(index, event.target.value.toLowerCase())}
                className="h-8 w-9 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              />
              <input
                type="text"
                aria-label={`Colour ${n} hex`}
                aria-invalid={invalid || undefined}
                value={draft}
                maxLength={7}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => handleHexInput(index, event.target.value)}
                onBlur={() => commitHex(index)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitHex(index);
                }}
                className="h-8 min-w-0 flex-1 rounded-md bg-transparent px-1.5 font-mono text-sm text-slate-800 focus-visible:outline-none dark:text-slate-100"
              />
              <button
                type="button"
                aria-label={`Remove colour ${n}`}
                disabled={!canRemove}
                onClick={() =>
                  onChange({ ...value, colors: value.colors.filter((_, i) => i !== index) })
                }
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <Icon icon="mdi:close" width="16" height="16" aria-hidden="true" />
              </button>
            </li>
          );
        })}
        {canAdd && (
          <li>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  colors: [...value.colors, nextColor(value.colors[value.colors.length - 1])],
                })
              }
              className="inline-flex h-[42px] w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-600 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:bg-indigo-500/10"
            >
              <Icon icon="mdi:plus" width="16" height="16" aria-hidden="true" /> Add colour
            </button>
          </li>
        )}
      </ul>
      {palette.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Your palette, into colour {targetIndex + 1}:
          </span>
          {palette.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Use palette colour ${swatch} for colour ${targetIndex + 1}`}
              title={swatch}
              onClick={() => setColor(targetIndex, swatch)}
              className="h-5 w-5 rounded-md border border-slate-300 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-600"
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default CustomBackgroundEditor;
