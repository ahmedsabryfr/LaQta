import { Icon } from '@iconify/react/offline';
import type { UpdateBanner } from '@/pages/popup/lib/updateBanner';
import { GITHUB_REPO_URL } from '@/shared/links';

const UPDATE_GUIDE_URL = `${GITHUB_REPO_URL}#updating`;

interface GithubUpdateCardProps {
  banner: UpdateBanner;
  currentVersion: string;
  /** True once the user has clicked Download for the available update. */
  downloadStarted: boolean;
  /** False where the browser cannot pick a folder (Brave): the card then offers only Download. */
  canUpdateInPlace: boolean;
  /** Opens the one-click update page. */
  onUpdateNow: () => void;
  onDownload: () => void;
  onWhatsNew: () => void;
  onRestart: () => void;
  onDismiss: () => void;
}

const versionChip =
  'rounded bg-slate-200 px-1.5 py-px font-mono text-[11px] text-slate-800 dark:bg-slate-700/60 dark:text-slate-100';

const primaryButton =
  'inline-flex shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:bg-indigo-500 dark:hover:bg-indigo-400';

const linkButton =
  'inline-flex items-center gap-1 rounded text-xs font-medium text-indigo-600 transition-colors hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400';

/**
 * Update banner for the GitHub build. It shows one of two states: a newer release is available
 * (Download), or the new files are already on disk and only a restart is left (Restart LaQta).
 * The wrapper is a polite live region, so the change between the two states is announced.
 */
export default function GithubUpdateCard({
  banner,
  currentVersion,
  downloadStarted,
  canUpdateInPlace,
  onUpdateNow,
  onDownload,
  onWhatsNew,
  onRestart,
  onDismiss,
}: GithubUpdateCardProps) {
  const isRestart = banner.kind === 'restart';
  const version = banner.kind === 'restart' ? banner.version : banner.update.version;

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative mb-4 rounded-xl border border-indigo-200 bg-indigo-50/60 py-3.5 pl-3.5 pr-10 dark:border-indigo-700/50 dark:bg-indigo-900/15 animate-in fade-in slide-in-from-top-2 duration-300"
    >
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500"
        >
          <Icon icon={isRestart ? 'mdi:restart' : 'mdi:download'} width="18" height="18" />
        </div>
        <div className="min-w-0 flex-1">
          {isRestart ? (
            <>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Restart to finish updating
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                LaQta <span className={versionChip}>v{version}</span> is ready
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                LaQta <span className={versionChip}>v{version}</span> is available
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                You have <span className={versionChip}>v{currentVersion}</span> · GitHub build
              </p>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={isRestart ? onRestart : canUpdateInPlace ? onUpdateNow : onDownload}
          className={primaryButton}
        >
          {isRestart ? 'Restart LaQta' : canUpdateInPlace ? 'Update now' : 'Download'}
        </button>
      </div>
      {!isRestart && (
        <>
          {downloadStarted && (
            <p className="ml-12 mt-2.5 text-xs text-slate-600 dark:text-slate-300">
              Unzip it over your LaQta folder, then come back and click Restart.{' '}
              <button
                type="button"
                onClick={() => {
                  void chrome.tabs.create({ url: UPDATE_GUIDE_URL });
                }}
                className={linkButton}
              >
                Update guide
                <Icon icon="mdi:arrow-top-right" width="12" height="12" aria-hidden="true" />
              </button>
            </p>
          )}
          <div className="ml-12 mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <button type="button" onClick={onWhatsNew} className={linkButton}>
              What&apos;s new in {version}
              <Icon icon="mdi:arrow-top-right" width="12" height="12" aria-hidden="true" />
            </button>
            {canUpdateInPlace && (
              <button type="button" onClick={onDownload} className={linkButton}>
                Download zip
              </button>
            )}
          </div>
        </>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="absolute right-2 top-2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-300"
        aria-label="Dismiss update notice"
      >
        <Icon icon="mdi:close" width="16" height="16" aria-hidden="true" />
      </button>
    </div>
  );
}
