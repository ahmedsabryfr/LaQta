import { Icon } from '@iconify/react/offline';

interface StarOnGitHubCardProps {
  /** `local` for builds from source; `rated` for a store user who already left a review. */
  variant: 'local' | 'rated';
  onStar: () => void;
  onNotNow: () => void;
}

const COPY = {
  local: {
    title: 'Building from source? Leave a star',
    body: 'LaQta is open source. A star helps other people find it.',
  },
  rated: {
    title: 'Enjoying LaQta? Star it on GitHub',
    body: 'LaQta is open source. A star helps other people find it.',
  },
} as const;

/** Star-only card, for installs that cannot (local) or no longer need to (rated) be asked to rate. */
export default function StarOnGitHubCard({ variant, onStar, onNotNow }: StarOnGitHubCardProps) {
  const { title, body } = COPY[variant];

  return (
    <div className="mb-4 rounded-xl border border-slate-200 bg-white/90 p-4 text-slate-800 shadow-sm dark:border-slate-600/60 dark:bg-slate-800/60 dark:text-slate-100">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] bg-[#24292f] text-white dark:bg-slate-700">
          <Icon icon="mdi:github" width="22" height="22" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{body}</p>

          <div className="mt-3 flex items-center gap-3">
            <button
              onClick={onStar}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              <Icon icon="mdi:star" width="14" height="14" className="text-amber-400" />
              Star on GitHub
            </button>
            <button
              onClick={onNotNow}
              className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
