// The editor's top bar: what is open on the left, undo and redo in the middle, the Layers toggle,
// Copy and Export on the right, and a ⋯ menu for the rest (layout, shortcuts, theme, Start over,
// Close image). Copy and Export are left out until there is an image to output.
import { useCallback, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ClipboardCopy,
  Download,
  Keyboard,
  Layers,
  LayoutTemplate,
  LoaderCircle,
  Monitor,
  Moon,
  MoreHorizontal,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import type { ThemePreference } from '@/types/settings';
import { HeaderMenu, MenuDivider, MenuItem, MenuLabel } from './header/HeaderMenu';
import { formatSourceLabel, type SourceInfo } from './header/headerLabels';

const MOD =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

// The build renames icon files, so take the path from the manifest rather than hard-coding it.
const getLogoUrl = () => {
  try {
    const icons = chrome.runtime.getManifest().icons;
    const path = icons?.['32'] ?? icons?.['48'] ?? icons?.['128'];
    return path ? chrome.runtime.getURL(path) : null;
  } catch {
    return null;
  }
};

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

const iconButton =
  'flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800';

const chip =
  'max-w-[16rem] truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300';

export interface EditorHeaderProps {
  filename?: string | null;
  source: SourceInfo | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** False on the start screen: Copy and Export have nothing to output yet. */
  showOutputActions?: boolean;
  /** The Layers panel toggle; left out when there is no image to list layers for. */
  layers?: { isOpen: boolean; onToggle: () => void } | null;
  canCopy: boolean;
  onCopy: () => void;
  canExport: boolean;
  onExport: () => void;
  isExportInProgress: boolean;
  /** "PNG · frame off", shown in the Export menu. */
  exportSummary: string;
  canOpenExportOptions: boolean;
  onOpenExportOptions: () => void;
  onShowShortcuts: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  canEditLayout: boolean;
  onEditLayout: () => void;
  canClearAll: boolean;
  onClearAll: () => void;
  canCloseImage: boolean;
  onCloseImage: () => void;
}

const EditorHeader = ({
  filename,
  source,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  showOutputActions = true,
  layers = null,
  canCopy,
  onCopy,
  canExport,
  onExport,
  isExportInProgress,
  exportSummary,
  canOpenExportOptions,
  onOpenExportOptions,
  onShowShortcuts,
  theme,
  onThemeChange,
  canEditLayout,
  onEditLayout,
  canClearAll,
  onClearAll,
  canCloseImage,
  onCloseImage,
}: EditorHeaderProps) => {
  const [openMenu, setOpenMenu] = useState<'export' | 'more' | null>(null);
  const exportMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeMenu = useCallback(() => setOpenMenu(null), []);
  const toggleMenu = (menu: 'export' | 'more') =>
    setOpenMenu((current) => (current === menu ? null : menu));
  const runAndClose = (action: () => void) => () => {
    setOpenMenu(null);
    action();
  };

  const logoUrl = getLogoUrl();
  const sourceLabel = source ? formatSourceLabel(source) : '';

  return (
    <header className="relative flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex min-w-0 items-center gap-2.5">
        {logoUrl && <img src={logoUrl} alt="" className="h-6 w-6 shrink-0" />}
        <h1 className="shrink-0 text-sm font-semibold">LaQta Editor</h1>
        {filename && (
          <span className={`${chip} font-medium`} title={filename}>
            {filename}
          </span>
        )}
        {sourceLabel && (
          <span className={`${chip} hidden tabular-nums lg:inline`} title={sourceLabel}>
            {sourceLabel}
          </span>
        )}
      </div>

      <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-0.5">
        <button
          type="button"
          className={iconButton}
          onClick={onUndo}
          disabled={!canUndo}
          title={`Undo (${MOD}Z)`}
          aria-label="Undo"
          aria-keyshortcuts="Control+Z Meta+Z"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={iconButton}
          onClick={onRedo}
          disabled={!canRedo}
          title={`Redo (${MOD}Shift+Z)`}
          aria-label="Redo"
          aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {layers && (
          <button
            type="button"
            className={`${iconButton} ${
              layers.isOpen
                ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25'
                : ''
            }`}
            onClick={layers.onToggle}
            aria-pressed={layers.isOpen}
            aria-label="Layers"
            title={`${layers.isOpen ? 'Hide' : 'Show'} layers (${MOD}Shift+L)`}
            aria-keyshortcuts="Control+Shift+L Meta+Shift+L"
          >
            <Layers className="h-4 w-4" />
          </button>
        )}
        {showOutputActions && (
          <>
            <button
              type="button"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              onClick={onCopy}
              disabled={!canCopy}
              title={`Copy the image (${MOD}C)`}
            >
              <ClipboardCopy className="h-4 w-4" />
              Copy
            </button>

            <div className="relative flex">
              <button
                type="button"
                className="flex h-8 items-center gap-1.5 rounded-l-lg bg-indigo-600 pr-2.5 pl-3 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={onExport}
                disabled={!canExport}
                title={`Export (${MOD}S): ${exportSummary}`}
              >
                {isExportInProgress ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {isExportInProgress ? 'Exporting…' : 'Export'}
              </button>
              <button
                ref={exportMenuButtonRef}
                type="button"
                className="flex h-8 items-center rounded-r-lg border-l border-indigo-500 bg-indigo-600 px-1.5 text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => toggleMenu('export')}
                disabled={!canOpenExportOptions}
                aria-label="Export options"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'export'}
              >
                <ChevronDown className="h-4 w-4" />
              </button>
              <HeaderMenu
                open={openMenu === 'export'}
                onClose={closeMenu}
                anchorRef={exportMenuButtonRef}
                label="Export"
              >
                <MenuLabel>{exportSummary}</MenuLabel>
                <MenuItem
                  icon={<SlidersHorizontal className="h-4 w-4" />}
                  label="Export options…"
                  hint={`${MOD}Shift+S`}
                  onSelect={runAndClose(onOpenExportOptions)}
                />
              </HeaderMenu>
            </div>
          </>
        )}

        <div className="relative">
          <button
            ref={moreMenuButtonRef}
            type="button"
            className={iconButton}
            onClick={() => toggleMenu('more')}
            aria-label="More"
            title="More"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'more'}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          <HeaderMenu
            open={openMenu === 'more'}
            onClose={closeMenu}
            anchorRef={moreMenuButtonRef}
            label="More"
          >
            {canEditLayout && (
              <>
                <MenuItem
                  icon={<LayoutTemplate className="h-4 w-4" />}
                  label="Edit layout"
                  onSelect={runAndClose(onEditLayout)}
                />
                <MenuDivider />
              </>
            )}
            <MenuItem
              icon={<Keyboard className="h-4 w-4" />}
              label="Keyboard shortcuts"
              hint="?"
              onSelect={runAndClose(onShowShortcuts)}
            />
            <MenuDivider />
            <MenuLabel>Theme</MenuLabel>
            {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
              <MenuItem
                key={value}
                icon={
                  theme === value ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />
                }
                label={label}
                checked={theme === value}
                onSelect={() => onThemeChange(value)}
              />
            ))}
            <MenuDivider />
            <MenuItem
              icon={<RotateCcw className="h-4 w-4" />}
              label="Start over"
              disabled={!canClearAll}
              onSelect={runAndClose(onClearAll)}
            />
            <MenuItem
              icon={<X className="h-4 w-4" />}
              label="Close image"
              danger
              disabled={!canCloseImage}
              onSelect={runAndClose(onCloseImage)}
            />
          </HeaderMenu>
        </div>
      </div>
    </header>
  );
};

export default EditorHeader;
