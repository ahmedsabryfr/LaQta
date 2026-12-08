import { Icon } from '@iconify/react/offline';
import { openShortcutSettings, SHORTCUTS_NOT_SET_MESSAGE } from '@/ui/lib/shortcuts';

/** Warning for capture commands Chrome has no key for, with a way to fix it. */
export default function ShortcutsNotSetNotice({
  className = '',
  withAction = true,
}: {
  className?: string;
  /** Hide the button where the surrounding dialog already has one. */
  withAction?: boolean;
}) {
  return (
    <div
      role="status"
      className={`rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200 ${className}`}
    >
      <p className="flex items-start gap-2 text-xs leading-[1.45]">
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="currentColor"
          aria-hidden="true"
          className="mt-px shrink-0"
        >
          <path d="M12 2 1 21h22L12 2Zm1 15h-2v-2h2v2Zm0-4h-2V9h2v4Z" />
        </svg>
        <span>{SHORTCUTS_NOT_SET_MESSAGE}</span>
      </p>
      {withAction && (
        <button
          type="button"
          onClick={openShortcutSettings}
          className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-md bg-amber-900 px-2.5 text-xs font-semibold text-white hover:bg-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:bg-amber-200 dark:text-amber-950 dark:hover:bg-amber-100 dark:focus-visible:outline-indigo-400"
        >
          <Icon icon="mdi:open-in-new" width="14" height="14" aria-hidden="true" />
          Set shortcuts in Chrome
        </button>
      )}
    </div>
  );
}
