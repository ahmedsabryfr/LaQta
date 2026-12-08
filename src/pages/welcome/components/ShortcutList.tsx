import {
  hasUnsetShortcuts,
  SHORTCUTS_NOT_SET_MESSAGE,
  spokenKey,
  type CaptureShortcut,
} from '@/ui/lib/shortcuts';

const kbd =
  'inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-b-2 font-[Poppins,sans-serif] border-slate-300 bg-white px-1.5 text-xs font-semibold text-slate-800 dark:border-white/20 dark:bg-white/10 dark:text-slate-100';

function ShortcutKeys({ keys }: { keys: string[] }) {
  return (
    <>
      <span className="flex items-center gap-1" aria-hidden="true">
        {keys.map((key, index) => (
          <kbd key={`${key}-${index}`} className={kbd}>
            {key}
          </kbd>
        ))}
      </span>
      <span className="sr-only">{keys.map(spokenKey).join(' + ')}</span>
    </>
  );
}

/** The capture shortcuts as Chrome currently binds them. */
export default function ShortcutList({ shortcuts }: { shortcuts: CaptureShortcut[] | null }) {
  if (shortcuts === null) {
    return <div className="h-40 w-full max-w-[18rem]" />;
  }
  if (shortcuts.length === 0) {
    return (
      <p className="max-w-[18rem] text-center text-sm text-slate-600 dark:text-slate-400">
        Your capture shortcuts are listed in Chrome’s keyboard shortcut settings.
      </p>
    );
  }
  return (
    <div className="w-full max-w-[18rem]">
      <dl className="divide-y divide-slate-200 dark:divide-white/10">
        {shortcuts.map((shortcut) => (
          <div
            key={shortcut.name}
            className="flex min-h-10 items-center justify-between gap-3 py-1"
          >
            <dt className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {shortcut.label}
            </dt>
            <dd>
              {shortcut.keys.length > 0 ? (
                <ShortcutKeys keys={shortcut.keys} />
              ) : (
                <span className="text-sm text-slate-600 dark:text-slate-400">Not set</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {hasUnsetShortcuts(shortcuts) && (
        <p
          role="status"
          className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
        >
          {SHORTCUTS_NOT_SET_MESSAGE}
        </p>
      )}
    </div>
  );
}
