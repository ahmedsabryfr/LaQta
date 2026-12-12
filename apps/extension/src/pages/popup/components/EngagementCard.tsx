import { Icon } from '@iconify/react/offline';

interface EngagementCardProps {
  onRate: () => void;
  onStar: () => void;
  onNotNow: () => void;
}

const choiceButton =
  'flex items-center gap-2.5 rounded-[10px] border border-slate-200 bg-white p-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-slate-600/60 dark:bg-slate-800/60 dark:text-slate-100 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-900/20';
const choiceTile =
  'flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-white';
const choiceHint = 'block text-[11px] font-normal text-slate-500 dark:text-slate-400';

/** Store installs: one card that asks for a rating or a GitHub star, whichever the user prefers. */
export default function EngagementCard({ onRate, onStar, onNotNow }: EngagementCardProps) {
  return (
    <div className="mb-4 rounded-xl border border-slate-200 bg-white/90 p-4 pb-3.5 text-slate-800 shadow-sm dark:border-slate-600/60 dark:bg-slate-800/60 dark:text-slate-100">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-indigo-500 to-violet-500 text-white">
          <Icon icon="mdi:shimmer" width="20" height="20" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Enjoying LaQta?</h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
            It&apos;s free and open source. Either of these helps it grow.
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={onRate} className={choiceButton}>
          <span className={`${choiceTile} bg-amber-500`}>
            <Icon icon="mdi:star" width="16" height="16" />
          </span>
          <span>
            Rate it
            <small className={choiceHint}>Chrome Web Store</small>
          </span>
        </button>
        <button onClick={onStar} className={choiceButton}>
          <span className={`${choiceTile} bg-[#24292f] dark:bg-slate-700`}>
            <Icon icon="mdi:github" width="16" height="16" />
          </span>
          <span>
            Star it
            <small className={choiceHint}>GitHub</small>
          </span>
        </button>
      </div>

      <div className="mt-2.5 text-right">
        <button
          onClick={onNotNow}
          className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
