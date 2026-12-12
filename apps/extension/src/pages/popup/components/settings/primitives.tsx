import { useId, type ReactNode } from 'react';
import { Icon } from '@iconify/react/offline';

/** Visible keyboard focus on every control. */
export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400';

/** Secondary text: slate-600 on light, slate-300 on dark (AA on both card colors). */
export const SECONDARY_TEXT = 'text-slate-600 dark:text-slate-300';
/** Tertiary text such as readouts and tick labels: slate-600 on light, slate-400 on dark. */
export const TERTIARY_TEXT = 'text-slate-600 dark:text-slate-400';

interface SettingsSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

/** A titled group of rows. `data-section` is what the tabs and the scroll spy look for. */
export function SettingsGroup({ id, title, children }: SettingsSectionProps) {
  const headingId = useId();
  return (
    <section data-section={id} aria-labelledby={headingId} className="mb-5">
      <h2
        id={headingId}
        className="mb-2 ml-1 font-sans text-xs font-semibold uppercase tracking-[0.07em] text-slate-600 dark:text-slate-400"
      >
        {title}
      </h2>
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131c31]">
        {children}
      </div>
    </section>
  );
}

/** Rows inside a group are separated by a hairline. */
export const ROW_SEPARATOR = '[&+*]:border-t [&+*]:border-slate-200 dark:[&+*]:border-slate-800';
export const ROW_BASE = `flex min-h-[52px] items-center gap-3 px-3.5 py-3 ${ROW_SEPARATOR}`;

export function RowIcon({ icon }: { icon: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-[7px] bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
    >
      <Icon icon={icon} width="16" height="16" />
    </span>
  );
}

interface RowTextProps {
  title: ReactNode;
  titleId?: string;
  description?: ReactNode;
  descriptionId?: string;
}

export function RowText({ title, titleId, description, descriptionId }: RowTextProps) {
  return (
    <span className="min-w-0 flex-1">
      <span
        id={titleId}
        className="block text-[13px] font-semibold text-slate-900 dark:text-slate-100"
      >
        {title}
      </span>
      {description && (
        <span id={descriptionId} className={`mt-px block text-xs leading-[1.45] ${SECONDARY_TEXT}`}>
          {description}
        </span>
      )}
    </span>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelledBy: string;
  /** Plain-text name, used as `aria-label` when the title is text. */
  label?: string;
  describedBy?: string;
  disabled?: boolean;
}

export function Switch({
  checked,
  onChange,
  labelledBy,
  label,
  describedBy,
  disabled,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={label ? undefined : labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full p-0 transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
        checked ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-slate-300 dark:bg-slate-700'
      } disabled:opacity-50`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform motion-reduce:transition-none ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  );
}

interface ToggleRowProps {
  icon: string;
  title: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** Icon tile, title, description and a switch. */
export function ToggleRow({
  icon,
  title,
  description,
  checked,
  onChange,
  disabled,
}: ToggleRowProps) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <div className={ROW_BASE}>
      <RowIcon icon={icon} />
      <RowText
        title={title}
        titleId={titleId}
        description={description}
        descriptionId={descriptionId}
      />
      <Switch
        checked={checked}
        onChange={onChange}
        labelledBy={titleId}
        label={typeof title === 'string' ? title : undefined}
        describedBy={description ? descriptionId : undefined}
        disabled={disabled}
      />
    </div>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  /** Stretch across the row instead of sitting at the end. */
  full?: boolean;
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  full = false,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`gap-0.5 rounded-[9px] border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950 ${
        full ? 'flex w-full' : 'inline-flex shrink-0'
      }`}
    >
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className={`rounded-[7px] px-2.5 py-[5px] text-xs font-semibold transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
              full ? 'flex-1' : ''
            } ${
              pressed
                ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.12)] dark:bg-indigo-500 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** A row whose controls sit under the title instead of beside it. */
export function StackedRow({ children }: { children: ReactNode }) {
  return (
    <div className={`flex min-h-[52px] flex-col gap-2.5 px-3.5 py-3 ${ROW_SEPARATOR}`}>
      {children}
    </div>
  );
}

export function StackedHead({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-3">{children}</div>;
}
