// The tool rail, docked on the left: rail entries in groups, each with its letters in the
// tooltip. Shape and Redact hold several tools: their icon follows the variant used last, and a
// corner triangle opens a flyout with every variant.
import { useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowUpRight,
  Circle,
  Crop,
  Eraser,
  Flashlight,
  Grid3x3,
  Hash,
  Highlighter,
  Minus,
  MousePointer2,
  Pencil,
  Scan,
  Square,
  Type,
  ZoomIn,
} from 'lucide-react';
import type { AnnotationTool, BlurStyle } from '@/types/annotation';
import {
  TOOL_GROUPS,
  getActiveVariant,
  getRailShortcuts,
  type RailEntry,
  type ToolVariant,
} from './utils/toolCatalog';

interface ToolSidebarProps {
  tool: AnnotationTool;
  /** The Blur tool's style, which tells Pixelate from Blur. */
  blurStyle: BlurStyle;
  onSelectTool: (tool: AnnotationTool) => void;
  onSelectVariant: (variant: ToolVariant) => void;
}

const TOOL_ICONS: Record<AnnotationTool, LucideIcon> = {
  select: MousePointer2,
  crop: Crop,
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

/** Variant icons where a tool has more than one look (Pixelate and Blur are both Blur). */
const VARIANT_ICONS: Record<string, LucideIcon> = {
  pixelate: Grid3x3,
  gaussian: Scan,
  solid: Eraser,
};

const getVariantIcon = (variant: ToolVariant): LucideIcon =>
  VARIANT_ICONS[variant.id] ?? TOOL_ICONS[variant.tool];

interface TooltipState {
  label: string;
  shortcut: string;
  top: number;
  left: number;
}

interface FlyoutState {
  entryId: string;
  top: number;
  left: number;
}

/**
 * The rail scrolls on short windows, which would clip a tooltip or flyout placed inside it, so
 * both are fixed to the viewport next to their button.
 */
const ToolSidebar = ({ tool, blurStyle, onSelectTool, onSelectVariant }: ToolSidebarProps) => {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [flyout, setFlyout] = useState<FlyoutState | null>(null);
  /** The tool each multi-tool entry used last, so its button picks and shows that one. */
  const [lastTools, setLastTools] = useState<Record<string, AnnotationTool>>({});
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const entry = TOOL_GROUPS.flatMap((group) => group.entries).find(
      (item) => item.tools.length > 1 && item.tools.some((candidate) => candidate.id === tool)
    );
    if (!entry) return;
    setLastTools((current) =>
      current[entry.id] === tool ? current : { ...current, [entry.id]: tool }
    );
  }, [tool]);

  // A press outside the flyout, Escape or a scroll of the rail closes it.
  useEffect(() => {
    if (!flyout) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (flyoutRef.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.(`[data-flyout-trigger="${flyout.entryId}"]`)) return;
      setFlyout(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFlyout(null);
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [flyout]);

  useEffect(() => {
    const menu = flyoutRef.current;
    (
      menu?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      menu?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')
    )?.focus();
  }, [flyout]);

  const showTooltip = (target: HTMLElement, label: string, shortcut: string) => {
    const rect = target.getBoundingClientRect();
    // Measured from the rail's edge, so it clears the rail's scrollbar on short windows.
    const railRight = target.closest('nav')?.getBoundingClientRect().right ?? rect.right;
    setTooltip({ label, shortcut, top: rect.top + rect.height / 2, left: railRight + 6 });
  };
  const hideTooltip = () => setTooltip(null);

  const toggleFlyout = (target: HTMLElement, entry: RailEntry) => {
    hideTooltip();
    if (flyout?.entryId === entry.id) {
      setFlyout(null);
      return;
    }
    const rect =
      target.closest('[data-rail-entry]')?.getBoundingClientRect() ??
      target.getBoundingClientRect();
    const railRight = target.closest('nav')?.getBoundingClientRect().right ?? rect.right;
    setFlyout({ entryId: entry.id, top: rect.top, left: railRight + 6 });
  };

  /** The tool an entry's button picks and shows: the active one, else the one used last. */
  const getEntryTool = (entry: RailEntry): AnnotationTool => {
    if (entry.tools.some((item) => item.id === tool)) return tool;
    const last = lastTools[entry.id];
    return last && entry.tools.some((item) => item.id === last) ? last : entry.tools[0].id;
  };

  const flyoutEntry = flyout
    ? TOOL_GROUPS.flatMap((group) => group.entries).find((entry) => entry.id === flyout.entryId)
    : undefined;

  return (
    <nav
      aria-label="Tools"
      className="relative z-20 flex w-14 shrink-0 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto [scrollbar-width:thin] border-r border-slate-200 bg-white py-2 dark:border-slate-800 dark:bg-slate-900"
      onScroll={() => {
        hideTooltip();
        setFlyout(null);
      }}
    >
      {TOOL_GROUPS.map((group, groupIndex) => (
        <div key={group.id} role="group" aria-label={group.label} className="flex flex-col gap-1">
          {groupIndex > 0 && (
            <div
              className="mx-auto my-1 h-px w-7 bg-slate-200 dark:bg-slate-700"
              aria-hidden="true"
            />
          )}
          {group.entries.map((entry) => {
            const entryTool = getEntryTool(entry);
            const variant = getActiveVariant(entry, entryTool, blurStyle);
            const Icon = variant ? getVariantIcon(variant) : TOOL_ICONS[entryTool];
            const isActive = entry.tools.some((item) => item.id === tool);
            const shortcuts = getRailShortcuts(entry);
            const label = variant ? `${entry.label}: ${variant.label}` : entry.label;
            const hasVariants = Boolean(entry.variants?.length);
            return (
              <div key={entry.id} className="relative" data-rail-entry={entry.id}>
                <button
                  type="button"
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                  onClick={() => (variant ? onSelectVariant(variant) : onSelectTool(entryTool))}
                  onPointerEnter={(event) => showTooltip(event.currentTarget, label, shortcuts)}
                  onPointerLeave={hideTooltip}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible')) {
                      showTooltip(event.currentTarget, label, shortcuts);
                    }
                  }}
                  onBlur={hideTooltip}
                  aria-label={`${label} (${shortcuts.split(' ').join(', ')})`}
                  aria-pressed={isActive}
                  aria-keyshortcuts={shortcuts}
                >
                  <Icon className="h-5 w-5" />
                </button>
                {hasVariants && (
                  <button
                    type="button"
                    data-flyout-trigger={entry.id}
                    aria-label={`${entry.label} variants`}
                    aria-haspopup="menu"
                    aria-expanded={flyout?.entryId === entry.id}
                    title={`${entry.label} variants`}
                    onClick={(event) => toggleFlyout(event.currentTarget, entry)}
                    className={`absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end rounded-br-lg p-0.5 ${
                      isActive
                        ? 'text-white/80 hover:text-white'
                        : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'
                    }`}
                  >
                    {/* A small corner triangle, like a split button's menu marker. */}
                    <svg viewBox="0 0 6 6" className="h-1.5 w-1.5" aria-hidden="true">
                      <path d="M6 0V6H0Z" fill="currentColor" />
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {flyout && flyoutEntry?.variants && (
        <div
          ref={flyoutRef}
          role="menu"
          aria-label={`${flyoutEntry.label} variants`}
          className="fixed z-50 flex min-w-44 flex-col gap-0.5 rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800"
          style={{ top: flyout.top, left: flyout.left }}
        >
          {flyoutEntry.variants.map((item) => {
            const ItemIcon = getVariantIcon(item);
            const isCurrent = getActiveVariant(flyoutEntry, tool, blurStyle)?.id === item.id;
            const letter = flyoutEntry.tools.find(
              (entryTool) => entryTool.id === item.tool
            )?.shortcut;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                aria-checked={isCurrent}
                onClick={() => {
                  onSelectVariant(item);
                  setFlyout(null);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                  event.preventDefault();
                  const items = [
                    ...(flyoutRef.current?.querySelectorAll<HTMLButtonElement>(
                      '[role="menuitemradio"]'
                    ) ?? []),
                  ];
                  const index = items.indexOf(event.currentTarget);
                  const step = event.key === 'ArrowDown' ? 1 : -1;
                  items[(index + step + items.length) % items.length]?.focus();
                }}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                  isCurrent
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <ItemIcon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {letter && (
                  <kbd className="rounded bg-slate-100 px-1 font-sans text-[10px] font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                    {letter}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>
      )}
      {tooltip && (
        <span
          aria-hidden="true"
          className="pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow-lg dark:bg-slate-700"
          style={{ top: tooltip.top, left: tooltip.left }}
        >
          {tooltip.label}
          <kbd className="rounded bg-white/15 px-1 font-sans text-[10px] font-semibold">
            {tooltip.shortcut}
          </kbd>
        </span>
      )}
    </nav>
  );
};

export default ToolSidebar;
