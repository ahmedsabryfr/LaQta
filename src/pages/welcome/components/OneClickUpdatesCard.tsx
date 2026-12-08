import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { isFolderPickerSupported } from '@/ui/lib/installFolderStore';
import { buttonStyles, cardStyles, display } from './primitives';

const setupUrl = (): string => {
  try {
    return chrome.runtime.getURL('update.html?setup=1');
  } catch {
    return 'update.html?setup=1';
  }
};

/**
 * GitHub build only. Offers to connect the one-click updater to the LaQta folder. Rendered only
 * inside a `process.env.LAQTA_CHANNEL === 'github'` branch of WelcomePage, so the store build
 * never contains it.
 */
export default function OneClickUpdatesCard() {
  if (!isFolderPickerSupported()) return null;

  return (
    <section
      aria-labelledby="one-click-title"
      className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 sm:pb-24"
    >
      <div className={`flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8 ${cardStyles}`}>
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-indigo-700/15 bg-indigo-50 text-indigo-700 dark:border-indigo-300/20 dark:bg-indigo-400/10 dark:text-indigo-300">
          <RefreshCw className="size-5" aria-hidden="true" />
        </span>
        <div className="flex-1">
          <h2
            id="one-click-title"
            className={`${display} text-xl font-semibold tracking-tight text-slate-950 dark:text-white`}
          >
            Turn on one-click updates
          </h2>
          <p className="mt-1 text-[0.9375rem] leading-6 text-slate-600 dark:text-slate-400">
            Choose your LaQta folder once. After that, a new version is one click in the popup, with
            no zip to unzip by hand.
          </p>
        </div>
        <a
          href={setupUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonStyles.primary} shrink-0`}
        >
          Set up
          <ArrowUpRight className="size-4" aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </section>
  );
}
