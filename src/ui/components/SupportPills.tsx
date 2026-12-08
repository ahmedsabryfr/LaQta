import { Icon } from '@iconify/react/offline';
import { GITHUB_REPO_URL, REVIEW_URL } from '@/shared/links';
import { useInstallType } from '@/ui/hooks/useInstallType';

const pill =
  'inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-[7px] text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-slate-600/60 dark:bg-slate-800/60 dark:text-slate-100 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-900/20';

interface SupportPillsProps {
  className?: string;
}

/**
 * Permanent "Star on GitHub" pill, plus "Rate on Web Store" on store installs (a local build is
 * not listed there). Plain anchors, so they make no request themselves.
 */
export default function SupportPills({ className = '' }: SupportPillsProps) {
  const installType = useInstallType();

  return (
    <div className={`flex flex-wrap items-center justify-center gap-2.5 ${className}`}>
      <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className={pill}>
        <Icon icon="mdi:github" width="14" height="14" />
        Star on GitHub
        <Icon icon="mdi:star-outline" width="14" height="14" className="text-amber-500" />
      </a>
      {installType === 'store' && (
        <a href={REVIEW_URL} target="_blank" rel="noopener noreferrer" className={pill}>
          <Icon icon="mdi:google-chrome" width="14" height="14" className="text-amber-500" />
          Rate on Web Store
        </a>
      )}
    </div>
  );
}
