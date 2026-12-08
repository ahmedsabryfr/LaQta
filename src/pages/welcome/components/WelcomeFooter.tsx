import SupportPills from '@/ui/components/SupportPills';
import { textLink } from './primitives';

interface WelcomeFooterProps {
  logoUrl: string;
  version: string | null;
  releaseNotesUrl: string;
}

export default function WelcomeFooter({ logoUrl, version, releaseNotesUrl }: WelcomeFooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.02]">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-8 dark:text-slate-400">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <img src={logoUrl} alt="" width={20} height={20} className="size-5" />
          <span translate="no" className="font-medium text-slate-900 dark:text-slate-100">
            LaQta
          </span>
          {version && <span className="tabular-nums">v{version}</span>}
          <span aria-hidden="true">·</span>
          <span>Apache-2.0</span>
        </p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <li>
              <a href={releaseNotesUrl} className={textLink}>
                Release notes
              </a>
            </li>
            <li>
              <SupportPills />
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
