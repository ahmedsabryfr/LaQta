import { Icon } from '@iconify/react/offline';

interface UpdateAvailableCardProps {
  currentVersion: string;
  version: string;
  onDownload: () => void;
  onWhatsNew: () => void;
  onDismiss: () => void;
}

const versionChip =
  'rounded bg-slate-200 px-1.5 py-px font-mono text-[11px] text-slate-800 dark:bg-slate-700/60 dark:text-slate-100';

export default function UpdateAvailableCard({
  currentVersion,
  version,
  onDownload,
  onWhatsNew,
  onDismiss,
}: UpdateAvailableCardProps) {
  return (
    <div
      role="status"
      className="relative mb-4 rounded-xl border border-indigo-200 bg-indigo-50/60 py-3.5 pl-3.5 pr-10 dark:border-indigo-700/50 dark:bg-indigo-900/15 animate-in fade-in slide-in-from-top-2 duration-300"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500">
          <Icon icon="mdi:download" width="18" height="18" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            New version available
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            <span className={versionChip}>v{currentVersion}</span> →{' '}
            <span className={versionChip}>v{version}</span> · local build
          </p>
        </div>
        <button
          onClick={onDownload}
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          Download
        </button>
      </div>
      <button
        onClick={onWhatsNew}
        className="ml-12 mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 transition-colors hover:underline dark:text-indigo-400"
      >
        What&apos;s new in {version}
        <Icon icon="mdi:arrow-top-right" width="12" height="12" />
      </button>
      <button
        onClick={onDismiss}
        className="absolute right-2 top-2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-300"
        aria-label="Dismiss update notice"
      >
        <Icon icon="mdi:close" width="16" height="16" />
      </button>
    </div>
  );
}
