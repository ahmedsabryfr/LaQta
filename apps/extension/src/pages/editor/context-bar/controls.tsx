// Small building blocks for the context bar: segmented buttons, a labelled slider, a number
// field that commits on Enter or blur, and the divider between groups.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export const Divider = () => (
  <div className="h-6 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
);

export const FieldLabel = ({ children }: { children: ReactNode }) => (
  <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
    {children}
  </span>
);

interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  title?: string;
  /** Shown instead of the label, which then names the button for screen readers. */
  icon?: ReactNode;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T | null;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
}

export const Segmented = <T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<T>) => (
  <div
    role="radiogroup"
    aria-label={label}
    className="flex shrink-0 items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800"
  >
    {options.map((option) => {
      const isActive = option.id === value;
      return (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={isActive}
          title={option.title ?? (option.icon ? option.label : undefined)}
          aria-label={option.icon ? option.label : undefined}
          className={`flex min-w-7 items-center justify-center rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
            isActive
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
          onClick={() => onChange(option.id)}
        >
          {option.icon ?? option.label}
        </button>
      );
    })}
  </div>
);

interface ToggleProps {
  label: string;
  title?: string;
  pressed: boolean;
  onChange: (pressed: boolean) => void;
  children?: ReactNode;
}

/** An on/off button (Bold, Halo, Label). */
export const Toggle = ({ label, title, pressed, onChange, children }: ToggleProps) => (
  <button
    type="button"
    aria-pressed={pressed}
    aria-label={children ? label : undefined}
    title={title ?? label}
    onClick={() => onChange(!pressed)}
    className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors ${
      pressed
        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
        : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
    }`}
  >
    {children ?? label}
  </button>
);

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

export const SliderField = ({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  onChange,
}: SliderFieldProps) => (
  <label className="flex shrink-0 items-center gap-2">
    <FieldLabel>{label}</FieldLabel>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-1.5 w-20 cursor-pointer accent-indigo-600 dark:accent-indigo-400"
      aria-label={label}
    />
    <span className="w-9 text-right text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
      {format(value)}
    </span>
  </label>
);

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onCommit: (value: number) => void;
  widthClass?: string;
}

/** A number typed here applies on Enter or when the field loses focus, never mid-typing. */
export const NumberField = ({
  label,
  value,
  min,
  max,
  suffix,
  onCommit,
  widthClass = 'w-12',
}: NumberFieldProps) => {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number.parseInt(draft.trim(), 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, parsed));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <span className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800">
      <input
        type="text"
        inputMode="numeric"
        value={draft}
        aria-label={label}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        className={`${widthClass} border-0 bg-transparent p-0 text-right text-xs font-semibold tabular-nums text-slate-900 outline-none focus:ring-0 dark:text-slate-100`}
      />
      {suffix && <span className="text-xs text-slate-400 dark:text-slate-500">{suffix}</span>}
    </span>
  );
};

interface IconButtonProps {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
  children: ReactNode;
}

export const IconButton = ({
  label,
  shortcut,
  onClick,
  disabled,
  tone = 'default',
  children,
}: IconButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={shortcut ? `${label} (${shortcut})` : label}
    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-40 ${
      tone === 'danger'
        ? 'text-slate-600 hover:bg-red-50 hover:text-red-600 dark:text-slate-300 dark:hover:bg-red-500/15 dark:hover:text-red-400'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
    }`}
  >
    {children}
  </button>
);
