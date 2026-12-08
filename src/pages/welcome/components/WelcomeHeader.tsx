import { PROJECT_LINKS } from '../extension';
import { display, ExternalLink, focusRing, GitHubMark } from './primitives';

interface WelcomeHeaderProps {
  logoUrl: string;
  version: string | null;
}

export default function WelcomeHeader({ logoUrl, version }: WelcomeHeaderProps) {
  return (
    <header className="relative z-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <img src={logoUrl} alt="" width={32} height={32} className="size-8" />
          <span translate="no" className={`${display} text-xl font-semibold tracking-tight`}>
            LaQta
          </span>
          {version && (
            <span className="rounded-full border border-slate-300/80 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600 dark:border-white/15 dark:text-slate-400">
              v{version}
            </span>
          )}
        </div>
        <ExternalLink
          href={PROJECT_LINKS.repo}
          className={`inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-900/5 hover:text-slate-950 sm:px-3 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white ${focusRing}`}
        >
          <GitHubMark className="size-5" />
          <span className="sr-only sm:not-sr-only">GitHub</span>
        </ExternalLink>
      </div>
    </header>
  );
}
