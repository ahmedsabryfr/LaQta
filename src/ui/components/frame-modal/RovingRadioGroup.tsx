import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { nextRovingIndex, type RovingOptions } from './keyboard';

export interface RadioOption<T extends string> {
  value: T;
  label: string;
}

interface RovingRadioGroupProps<T extends string> {
  /** Accessible name of the group; use labelledBy for a visible heading instead. */
  label?: string;
  labelledBy?: string;
  /** The checked value; null when none of the options matches. */
  value: T | null;
  options: ReadonlyArray<RadioOption<T>>;
  onChange: (next: T) => void;
  className?: string;
  optionClassName: (checked: boolean) => string;
  renderOption: (option: RadioOption<T>, checked: boolean) => ReactNode;
  /** Gives each option an accessible name when its content is not text. */
  optionLabel?: (option: RadioOption<T>) => string;
  roving?: RovingOptions;
}

/**
 * A radio group made of buttons: one Tab stop (the checked option), arrow keys, Home and End move
 * the selection and the focus together.
 */
function RovingRadioGroup<T extends string>({
  label,
  labelledBy,
  value,
  options,
  onChange,
  className,
  optionClassName,
  renderOption,
  optionLabel,
  roving,
}: RovingRadioGroupProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const checkedIndex = options.findIndex((option) => option.value === value);
  const tabStop = checkedIndex === -1 ? 0 : checkedIndex;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = nextRovingIndex(event.key, index, options.length, roving);
    if (next === null) return;
    event.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} aria-labelledby={labelledBy} className={className}>
      {options.map((option, index) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={optionLabel?.(option)}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={optionClassName(checked)}
          >
            {renderOption(option, checked)}
          </button>
        );
      })}
    </div>
  );
}

export default RovingRadioGroup;
