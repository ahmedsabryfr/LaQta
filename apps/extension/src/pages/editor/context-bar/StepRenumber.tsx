// Start at + Renumber: numbers every step from a start number, in stack order.
import { useState } from 'react';
import { STEP_NUMBER_MAX, STEP_NUMBER_MIN } from '../utils/stepNumber';
import { FieldLabel, NumberField } from './controls';

export interface ContextBarStepRenumber {
  /** The first step's number, where a renumber starts unless another start is typed. */
  firstNumber: number;
  /** True when renumbering from `start` would change nothing. */
  isInSequence: (start: number) => boolean;
  onRenumber: (start: number) => void;
}

const StepRenumber = ({ firstNumber, isInSequence, onRenumber }: ContextBarStepRenumber) => {
  // A typed start sticks until the steps change their first number.
  const [typed, setTyped] = useState<{ start: number; firstNumber: number } | null>(null);
  const start = typed && typed.firstNumber === firstNumber ? typed.start : firstNumber;
  const inSequence = isInSequence(start);
  return (
    <div className="flex shrink-0 items-center gap-2">
      <FieldLabel>Start at</FieldLabel>
      <NumberField
        label="Renumber steps starting at"
        value={start}
        min={STEP_NUMBER_MIN}
        max={STEP_NUMBER_MAX}
        onCommit={(value) => setTyped({ start: value, firstNumber })}
      />
      <button
        type="button"
        onClick={() => onRenumber(start)}
        disabled={inSequence}
        title={
          inSequence
            ? 'The steps already run in order from this number'
            : 'Number every step from Start at, in stack order (back to front, as in the Layers panel)'
        }
        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:cursor-default disabled:text-slate-400 disabled:hover:bg-transparent dark:text-indigo-300 dark:hover:bg-indigo-500/15 dark:disabled:text-slate-500"
      >
        Renumber
      </button>
    </div>
  );
};

export default StepRenumber;
