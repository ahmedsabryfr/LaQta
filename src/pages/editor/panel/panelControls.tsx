// Small controls for the right panel: sections, rows, a segmented control, a switch and a number
// field that commits on blur or Enter.
import { useEffect, useId, useState, type ReactNode } from 'react';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:focus-visible:ring-indigo-400';

export const PanelSection = ({
  title,
  titleId,
  children,
}: {
  title?: string;
  titleId?: string;
  children: ReactNode;
}) => (
  <section className="space-y-2.5 border-b border-slate-200 px-4 py-3.5 last:border-b-0 dark:border-slate-800">
    {title && (
      <h3
        id={titleId}
        className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400"
      >
        {title}
      </h3>
    )}
    {children}
  </section>
);

export const PanelRow = ({
  label,
  labelId,
  htmlFor,
  children,
}: {
  label: string;
  labelId?: string;
  htmlFor?: string;
  children: ReactNode;
}) => (
  <div className="flex min-h-7 items-center justify-between gap-3">
    <label id={labelId} htmlFor={htmlFor} className="text-sm text-slate-700 dark:text-slate-200">
      {label}
    </label>
    {children}
  </div>
);

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  title?: string;
}

/** A radio group drawn as a segmented control; arrow keys move the choice. */
export const PanelSegmented = <T extends string>({
  label,
  value,
  options,
  onChange,
  full = false,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (value: T) => void;
  full?: boolean;
}) => {
  const enabled = options.filter((option) => !option.disabled);
  const move = (direction: 1 | -1) => {
    const index = enabled.findIndex((option) => option.value === value);
    const next = enabled[(index + direction + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`${full ? 'flex w-full' : 'inline-flex'} items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800`}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={option.disabled}
            title={option.title}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                event.preventDefault();
                move(1);
              } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                event.preventDefault();
                move(-1);
              }
            }}
            className={`${full ? 'flex-1' : ''} rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING} ${
              checked
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-950 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};

export const PanelSwitch = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => {
  const id = useId();
  return (
    <PanelRow label={label} htmlFor={id}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${FOCUS_RING} ${
          checked ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-0.5'
          }`}
        />
      </button>
    </PanelRow>
  );
};

/** A whole-number field that keeps what is typed and commits on blur or Enter. */
export const PanelNumberField = ({
  label,
  value,
  min,
  max,
  onCommit,
  suffix,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  suffix?: string;
}) => {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900">
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        className="w-full min-w-0 border-0 bg-transparent p-0 text-sm tabular-nums text-slate-900 outline-none focus:ring-0 dark:text-slate-100"
      />
      {suffix && <span className="text-xs text-slate-400 dark:text-slate-500">{suffix}</span>}
    </span>
  );
};
