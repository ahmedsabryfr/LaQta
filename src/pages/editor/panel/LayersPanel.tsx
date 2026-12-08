// The Layers tab: every shape by paint section, frontmost first, with visibility, lock, rename
// and drag-to-reorder within a section. A group shows as one collapsible row at its topmost
// member. Selection here and on the canvas is the same selection.
import { useEffect, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowUpRight,
  ChevronRight,
  Circle,
  Eraser,
  Eye,
  EyeOff,
  Flashlight,
  Group as GroupIcon,
  Hash,
  Highlighter,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Minus,
  Pencil,
  Scan,
  Square,
  Type,
  ZoomIn,
} from 'lucide-react';
import type { AnnotationShape } from '@/types/annotation';
import type { DropPlacement } from '../utils/layerOrder';
import type { PaintGroup } from '../stage/stageLayers';
import {
  getGroupLabel,
  getLayerLabel,
  getLayerSections,
  type LayerFlag,
  type LayerRow,
} from '../utils/layers';

const SHAPE_ICONS: Record<string, LucideIcon> = {
  rect: Square,
  circle: Circle,
  arrow: ArrowUpRight,
  text: Type,
  pen: Pencil,
  highlighter: Highlighter,
  blur: Scan,
  callout: Hash,
  cover: Eraser,
  spotlight: Flashlight,
  line: Minus,
  magnify: ZoomIn,
};

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 dark:focus-visible:ring-indigo-400';

interface LayersPanelProps {
  shapes: AnnotationShape[];
  selectedIds: string[];
  imageWidth: number;
  imageHeight: number;
  /** Selects these shapes; `additive` (Shift or Ctrl/Cmd) adds them, or takes them out. */
  onSelect: (ids: string[], additive: boolean) => void;
  onToggleFlag: (ids: string[], flag: LayerFlag) => void;
  onRenameShape: (id: string, name: string) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onMoveLayers: (movingIds: string[], targetIds: string[], placement: DropPlacement) => boolean;
}

interface DragState {
  section: PaintGroup;
  rowKey: string;
  ids: string[];
}

interface DropTarget {
  rowKey: string;
  placement: DropPlacement;
}

const rowIdsOf = (row: LayerRow) =>
  row.kind === 'group' ? row.members.map((shape) => shape.id) : [row.shape.id];

const isAdditiveClick = (event: MouseEvent | KeyboardEvent) =>
  event.shiftKey || event.ctrlKey || event.metaKey;

/** The name field shown in place of a row's label while it is being renamed. */
const RenameField = ({
  initial,
  label,
  onCommit,
  onCancel,
}: {
  initial: string;
  label: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) => {
  const [value, setValue] = useState(initial);
  const doneRef = useRef(false);
  const finish = (commit: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (commit) onCommit(value);
    else onCancel();
  };
  return (
    <input
      type="text"
      value={value}
      aria-label={label}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          finish(true);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          finish(false);
        }
      }}
      className="h-6 min-w-0 flex-1 rounded border border-indigo-400 bg-white px-1.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-indigo-400 dark:bg-slate-800 dark:text-slate-100"
    />
  );
};

const FlagButton = ({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  /** Hidden or locked: kept visible so the state reads at a glance. */
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    aria-pressed={active}
    onClick={(event) => {
      event.stopPropagation();
      onClick();
    }}
    onDoubleClick={(event) => event.stopPropagation()}
    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:opacity-100 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white ${FOCUS_RING} ${
      active ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-100'
    }`}
  >
    {children}
  </button>
);

const LayersPanel = ({
  shapes,
  selectedIds,
  imageWidth,
  imageHeight,
  onSelect,
  onToggleFlag,
  onRenameShape,
  onRenameGroup,
  onMoveLayers,
}: LayersPanelProps) => {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const sections = getLayerSections(shapes);
  const selected = new Set(selectedIds);
  /** Every member of a group, in any section: the eye, lock and selection act on all of them. */
  const groupMemberIds = (groupId: string) =>
    shapes.filter((shape) => shape.groupId === groupId).map((shape) => shape.id);

  // Keep the selected row in view when the selection changes, from here or from the canvas.
  const selectionKey = selectedIds.join('|');
  useEffect(() => {
    if (!selectionKey) return;
    const row = listRef.current?.querySelector<HTMLElement>('[data-selected="true"]');
    row?.scrollIntoView({ block: 'nearest' });
  }, [selectionKey]);

  const toggleExpanded = (groupId: string) =>
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });

  const handleRowKeyDown = (event: KeyboardEvent<HTMLDivElement>, row: LayerRow, key: string) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault();
      setRenamingKey(key);
    } else if (event.key === ' ') {
      event.preventDefault();
      const ids = row.kind === 'group' ? groupMemberIds(row.groupId) : [row.shape.id];
      onSelect(ids, isAdditiveClick(event));
    }
  };

  const clearDrag = () => {
    setDrag(null);
    setDropTarget(null);
  };

  const handleDragOver = (
    event: DragEvent<HTMLDivElement>,
    section: PaintGroup,
    row: LayerRow,
    key: string
  ) => {
    // Only a row of the same section takes the drop; anything else shows no indicator.
    if (!drag || drag.section !== section || drag.rowKey === key) {
      if (dropTarget) setDropTarget(null);
      return;
    }
    if (row.kind === 'shape' && drag.ids.includes(row.shape.id)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const bounds = event.currentTarget.getBoundingClientRect();
    const placement: DropPlacement =
      event.clientY < bounds.top + bounds.height / 2 ? 'above' : 'below';
    if (dropTarget?.rowKey !== key || dropTarget.placement !== placement) {
      setDropTarget({ rowKey: key, placement });
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, row: LayerRow, key: string) => {
    event.preventDefault();
    if (drag && dropTarget?.rowKey === key) {
      onMoveLayers(drag.ids, rowIdsOf(row), dropTarget.placement);
    }
    clearDrag();
  };

  const renderFlags = (ids: string[], hidden: boolean, locked: boolean, label: string) => (
    <>
      <FlagButton
        label={hidden ? `Show ${label}` : `Hide ${label}`}
        active={hidden}
        onClick={() => onToggleFlag(ids, 'hidden')}
      >
        {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </FlagButton>
      <FlagButton
        label={locked ? `Unlock ${label}` : `Lock ${label}`}
        active={locked}
        onClick={() => onToggleFlag(ids, 'locked')}
      >
        {locked ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
      </FlagButton>
    </>
  );

  const renderDropIndicator = (key: string) =>
    dropTarget?.rowKey === key ? (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-1 left-1 h-0.5 rounded-full bg-indigo-500 ${
          dropTarget.placement === 'above' ? '-top-px' : '-bottom-px'
        }`}
      />
    ) : null;

  const renderShapeRow = (
    shape: AnnotationShape,
    section: PaintGroup,
    row: LayerRow,
    options: { nested: boolean }
  ) => {
    const key = shape.id;
    const label = getLayerLabel(shape);
    const Icon = SHAPE_ICONS[shape.type] ?? Square;
    const isSelected = selected.has(shape.id);
    const isRenaming = renamingKey === key;
    // A grouped shape moves with its group; only loose shapes drag on their own.
    const canDrag = !options.nested && !isRenaming;
    return (
      <div
        key={key}
        role="option"
        aria-selected={isSelected}
        data-selected={isSelected}
        tabIndex={0}
        draggable={canDrag}
        onClick={(event) => onSelect([shape.id], isAdditiveClick(event))}
        onDoubleClick={() => setRenamingKey(key)}
        onKeyDown={(event) => handleRowKeyDown(event, row, key)}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', label);
          setDrag({ section, rowKey: key, ids: [shape.id] });
        }}
        onDragEnd={clearDrag}
        onDragOver={(event) => !options.nested && handleDragOver(event, section, row, key)}
        onDrop={(event) => handleDrop(event, row, key)}
        className={`group/row relative flex h-8 cursor-default items-center gap-2 rounded-md pr-1 text-sm select-none ${FOCUS_RING} ${
          options.nested ? 'pl-8' : 'pl-2'
        } ${
          isSelected
            ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-100'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
        } ${shape.hidden ? 'opacity-60' : ''}`}
      >
        {renderDropIndicator(key)}
        <Icon className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        {isRenaming ? (
          <RenameField
            initial={shape.name ?? ''}
            label={`Rename ${label}`}
            onCommit={(value) => {
              setRenamingKey(null);
              onRenameShape(shape.id, value);
            }}
            onCancel={() => setRenamingKey(null)}
          />
        ) : (
          <span className="min-w-0 flex-1 truncate" title={label}>
            {label}
          </span>
        )}
        {renderFlags([shape.id], Boolean(shape.hidden), Boolean(shape.locked), label)}
      </div>
    );
  };

  const renderGroupRow = (row: Extract<LayerRow, { kind: 'group' }>, section: PaintGroup) => {
    const key = `group:${row.groupId}`;
    const allIds = groupMemberIds(row.groupId);
    const members = shapes.filter((shape) => shape.groupId === row.groupId);
    const label = getGroupLabel(members);
    const isSelected = allIds.every((id) => selected.has(id));
    // A member picked on its own opens its group so the picked row shows.
    const hasSelectedMember = row.members.some((shape) => selected.has(shape.id));
    const isExpanded = expandedGroups.has(row.groupId) || (hasSelectedMember && !isSelected);
    const isRenaming = renamingKey === key;
    const hidden = members.every((shape) => shape.hidden);
    const locked = members.every((shape) => shape.locked);
    const elsewhere = allIds.length - row.members.length;
    return (
      <div key={key} role="group" aria-label={label}>
        <div
          role="option"
          aria-selected={isSelected}
          aria-expanded={isExpanded}
          data-selected={isSelected}
          tabIndex={0}
          draggable={!isRenaming}
          onClick={(event) => onSelect(allIds, isAdditiveClick(event))}
          onDoubleClick={() => setRenamingKey(key)}
          onKeyDown={(event) => {
            if (event.target === event.currentTarget && event.key === 'ArrowRight') {
              // Opening the group, not nudging the selection.
              event.stopPropagation();
              setExpandedGroups((current) => new Set(current).add(row.groupId));
              return;
            }
            if (event.target === event.currentTarget && event.key === 'ArrowLeft') {
              event.stopPropagation();
              setExpandedGroups((current) => {
                const next = new Set(current);
                next.delete(row.groupId);
                return next;
              });
              return;
            }
            handleRowKeyDown(event, row, key);
          }}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', label);
            setDrag({ section, rowKey: key, ids: rowIdsOf(row) });
          }}
          onDragEnd={clearDrag}
          onDragOver={(event) => handleDragOver(event, section, row, key)}
          onDrop={(event) => handleDrop(event, row, key)}
          className={`group/row relative flex h-8 cursor-default items-center gap-1.5 rounded-md pr-1 pl-0.5 text-sm select-none ${FOCUS_RING} ${
            isSelected
              ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-100'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
          } ${hidden ? 'opacity-60' : ''}`}
        >
          {renderDropIndicator(key)}
          <button
            type="button"
            aria-label={isExpanded ? `Collapse ${label}` : `Expand ${label}`}
            onClick={(event) => {
              event.stopPropagation();
              toggleExpanded(row.groupId);
            }}
            onDoubleClick={(event) => event.stopPropagation()}
            className={`flex h-6 w-5 shrink-0 items-center justify-center rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white ${FOCUS_RING}`}
          >
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
            />
          </button>
          <GroupIcon
            className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          {isRenaming ? (
            <RenameField
              initial={members.find((shape) => shape.groupName)?.groupName ?? ''}
              label={`Rename ${label}`}
              onCommit={(value) => {
                setRenamingKey(null);
                onRenameGroup(row.groupId, value);
              }}
              onCancel={() => setRenamingKey(null)}
            />
          ) : (
            <span className="min-w-0 flex-1 truncate" title={label}>
              {label}
              <span className="ml-1.5 text-xs text-slate-400 dark:text-slate-500">
                {row.members.length}
                {elsewhere > 0 ? ` + ${elsewhere} in other sections` : ''}
              </span>
            </span>
          )}
          {renderFlags(allIds, hidden, locked, label)}
        </div>
        {isExpanded &&
          row.members.map((shape) => renderShapeRow(shape, section, row, { nested: true }))}
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="layers-panel">
      <p className="shrink-0 border-b border-slate-200 px-4 py-2.5 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Sections always paint in this order, front to back. Drag a layer to reorder it within its
        section.
      </p>
      <div
        ref={listRef}
        role="listbox"
        aria-label="Layers"
        aria-multiselectable="true"
        className="min-h-0 flex-1 overflow-y-auto px-2 py-2"
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDropTarget(null);
          }
        }}
      >
        {sections.length === 0 && (
          <p className="px-2 py-3 text-sm text-slate-500 dark:text-slate-400">
            No annotations yet. Shapes you draw show up here.
          </p>
        )}
        {sections.map((section) => (
          <div key={section.id} className="mb-2" role="presentation">
            <h3 className="px-2 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {section.label}
            </h3>
            {section.rows.map((row) =>
              row.kind === 'group'
                ? renderGroupRow(row, section.id)
                : renderShapeRow(row.shape, section.id, row, { nested: false })
            )}
          </div>
        ))}
        <div
          role="presentation"
          className="mt-1 flex h-8 items-center gap-2 rounded-md border-t border-slate-200 pr-1 pl-2 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400"
          title="The captured image sits under every layer"
        >
          <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">
            Capture · {imageWidth} × {imageHeight}
          </span>
          <span className="flex h-6 w-6 items-center justify-center" aria-label="Locked">
            <Lock className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
};

export default LayersPanel;
