import { Icon } from '@iconify/react/offline';
import type { ChangeTag, VersionEntry } from '@/data/changelog';
import { useConfetti } from '@/ui/hooks/useConfetti';

const tagStyles: Record<ChangeTag, string> = {
  added: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  fixed: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  changed: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
  removed: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
};

const tagLabels: Record<ChangeTag, string> = {
  added: 'Added',
  fixed: 'Fixed',
  changed: 'Changed',
  removed: 'Removed',
};

interface WhatsNewCardProps {
  entry: VersionEntry;
  onDismiss: () => void;
  onViewReleaseNotes: () => void;
}

export default function WhatsNewCard({ entry, onDismiss, onViewReleaseNotes }: WhatsNewCardProps) {
  useConfetti('subtle');

  return (
    <div className="relative mb-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-700/50 dark:bg-indigo-900/15 animate-in fade-in slide-in-from-top-2 duration-300">
      {/* Dismiss button */}
      <button
        onClick={onDismiss}
        className="absolute right-2 top-2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-300"
        aria-label="Dismiss"
      >
        <Icon icon="line-md:close-small" width="16" height="16" />
      </button>

      {/* Header: version badge + headline */}
      <div className="mb-3 flex items-center gap-2 pr-6">
        <span className="inline-flex items-center rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white dark:bg-indigo-500">
          v{entry.version}
        </span>
        <span className="text-sm font-semibold text-slate-800 dark:text-white">
          {entry.headline}
        </span>
      </div>

      {/* Highlights */}
      <ul className="mb-3 space-y-1.5">
        {entry.highlights.map((change, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span
              className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none ${tagStyles[change.tag]}`}
            >
              {tagLabels[change.tag]}
            </span>
            <span>{change.text}</span>
          </li>
        ))}
      </ul>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button
          onClick={onViewReleaseNotes}
          className="text-xs font-medium text-indigo-600 transition-colors hover:text-indigo-700 hover:underline dark:text-indigo-400 dark:hover:text-indigo-300"
        >
          Release Notes
        </button>
        <button
          onClick={onDismiss}
          className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
