import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { claimEscape, isTopModal, pushModal, removeModal } from './modalStack';

// Elements with tabindex="-1" (the unchecked options of a roving radio group or tab list) are not
// Tab stops, so they are left out of the trap's first and last.
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(',');

interface UseModalA11yOptions {
  /** Whether the modal is currently shown. */
  open: boolean;
  /**
   * Called on Escape. Omit when the modal already handles Escape itself so the
   * key is not handled twice.
   */
  onClose?: () => void;
  /** Dialog element to focus, trap Tab in and restore focus from. */
  dialogRef: RefObject<HTMLElement | null>;
}

const getFocusable = (container: HTMLElement | null): HTMLElement[] =>
  Array.from(container?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);

/**
 * Basic dialog accessibility: focuses the first focusable element on open,
 * traps Tab/Shift+Tab, closes on Escape (when onClose is given) and restores
 * focus to the previously focused element on close.
 */
const useModalA11y = ({ open, onClose, dialogRef }: UseModalA11yOptions) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    const id = pushModal();
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      if (!dialog.hasAttribute('tabindex')) dialog.tabIndex = -1;
      (getFocusable(dialog)[0] ?? dialog).focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const close = onCloseRef.current;
        if (close && claimEscape(event, id)) close();
        return;
      }

      if (event.key !== 'Tab' || !isTopModal(id)) return;
      const container = dialogRef.current;
      if (!container) return;

      const focusable = getFocusable(container);
      if (!focusable.length) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!container.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (active === first || active === container)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      removeModal(id);
      if (previouslyFocused && previouslyFocused.isConnected) previouslyFocused.focus();
    };
  }, [open, dialogRef]);
};

export default useModalA11y;
