// Buttons that act on the selection: align and distribute (several shapes), group and ungroup,
// duplicate, stacking order and delete. Each tooltip names its shortcut.
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  BringToFront,
  Copy,
  Group,
  SendToBack,
  Trash2,
  Ungroup,
} from 'lucide-react';
import type { AlignMode, DistributeAxis } from '../utils/alignment';
import { Divider, IconButton } from './controls';

export interface ContextBarSelection {
  /** How many shapes are selected. */
  count: number;
  canAlign: boolean;
  canDistribute: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: DistributeAxis) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDelete: () => void;
}

const ALIGN_BUTTONS = [
  { mode: 'left', label: 'Align left edges', Icon: AlignStartVertical },
  { mode: 'hcenter', label: 'Align horizontal centres', Icon: AlignCenterVertical },
  { mode: 'right', label: 'Align right edges', Icon: AlignEndVertical },
  { mode: 'top', label: 'Align top edges', Icon: AlignStartHorizontal },
  { mode: 'vmiddle', label: 'Align vertical centres', Icon: AlignCenterHorizontal },
  { mode: 'bottom', label: 'Align bottom edges', Icon: AlignEndHorizontal },
] as const;

const ICON = 'h-4 w-4';

const SelectionActions = ({ selection }: { selection: ContextBarSelection }) => {
  const isMulti = selection.count > 1;
  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Selection actions">
      {isMulti && (
        <>
          {ALIGN_BUTTONS.map(({ mode, label, Icon }) => (
            <IconButton
              key={mode}
              label={label}
              disabled={!selection.canAlign}
              onClick={() => selection.onAlign(mode)}
            >
              <Icon className={ICON} />
            </IconButton>
          ))}
          <IconButton
            label="Distribute horizontally"
            disabled={!selection.canDistribute}
            onClick={() => selection.onDistribute('horizontal')}
          >
            <AlignHorizontalDistributeCenter className={ICON} />
          </IconButton>
          <IconButton
            label="Distribute vertically"
            disabled={!selection.canDistribute}
            onClick={() => selection.onDistribute('vertical')}
          >
            <AlignVerticalDistributeCenter className={ICON} />
          </IconButton>
          <Divider />
        </>
      )}
      {(isMulti || selection.canUngroup) && (
        <>
          <IconButton
            label="Group"
            shortcut="Ctrl+G"
            disabled={!selection.canGroup}
            onClick={selection.onGroup}
          >
            <Group className={ICON} />
          </IconButton>
          <IconButton
            label="Ungroup"
            shortcut="Ctrl+Shift+G"
            disabled={!selection.canUngroup}
            onClick={selection.onUngroup}
          >
            <Ungroup className={ICON} />
          </IconButton>
          <Divider />
        </>
      )}
      <IconButton label="Duplicate" shortcut="Ctrl+D" onClick={selection.onDuplicate}>
        <Copy className={ICON} />
      </IconButton>
      <IconButton label="Bring forward" shortcut="Ctrl+]" onClick={selection.onBringForward}>
        <BringToFront className={ICON} />
      </IconButton>
      <IconButton label="Send backward" shortcut="Ctrl+[" onClick={selection.onSendBackward}>
        <SendToBack className={ICON} />
      </IconButton>
      <IconButton label="Delete" shortcut="Del" tone="danger" onClick={selection.onDelete}>
        <Trash2 className={ICON} />
      </IconButton>
    </div>
  );
};

export default SelectionActions;
