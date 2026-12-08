// A small popover menu for the editor header. It closes on a click outside and on Escape; the
// Escape is marked handled so the editor's own Escape (deselect, leave a tool) does not also run.
import { useEffect, useRef, type ReactNode } from 'react';

interface HeaderMenuProps {
  open: boolean;
  onClose: () => void;
  /** The button that toggles the menu; clicks on it are not "outside". */
  anchorRef: React.RefObject<HTMLElement | null>;
  label: string;
  align?: 'left' | 'right';
  children: ReactNode;
}

export const HeaderMenu = ({
  open,
  onClose,
  anchorRef,
  label,
  align = 'right',
  children,
}: HeaderMenuProps) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
      anchorRef.current?.focus();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    // Capture, so this runs before the editor's window listener sees the Escape.
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [anchorRef, onClose, open]);

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      className={`absolute top-full z-40 mt-1.5 min-w-56 rounded-xl border border-slate-200 bg-white p-1.5 text-sm text-slate-700 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      {children}
    </div>
  );
};

interface MenuItemProps {
  icon?: ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  onSelect: () => void;
}

export const MenuItem = ({
  icon,
  label,
  hint,
  danger,
  disabled,
  checked,
  onSelect,
}: MenuItemProps) => (
  <button
    type="button"
    role={checked === undefined ? 'menuitem' : 'menuitemradio'}
    aria-checked={checked}
    disabled={disabled}
    onClick={onSelect}
    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
      danger
        ? 'text-red-600 hover:bg-red-50 focus-visible:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10 dark:focus-visible:bg-red-500/10'
        : 'hover:bg-slate-100 focus-visible:bg-slate-100 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800'
    } ${checked ? 'font-medium text-indigo-600 dark:text-indigo-400' : ''}`}
  >
    <span className="flex h-4 w-4 shrink-0 items-center justify-center">{icon}</span>
    <span className="flex-1">{label}</span>
    {hint && <kbd className="font-sans text-xs text-slate-400 dark:text-slate-500">{hint}</kbd>}
  </button>
);

export const MenuDivider = () => (
  <div role="separator" className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
);

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <div className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-slate-400 dark:text-slate-500">
    {children}
  </div>
);
