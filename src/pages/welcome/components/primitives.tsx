import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Icon } from '@iconify/react/offline';

/** Space Grotesk, the app's display face (Poppins is the body face, set on `body`). */
export const display = "font-['Space_Grotesk',sans-serif]";

export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400';

const buttonBase = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${focusRing}`;

export const buttonStyles = {
  primary: `${buttonBase} bg-indigo-600 text-white shadow-sm shadow-indigo-900/10 hover:bg-indigo-700`,
  inverse: `${buttonBase} bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200`,
  secondary: `${buttonBase} border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:hover:border-white/25 dark:hover:bg-white/10`,
} as const;

export const textLink = `rounded-sm font-medium text-indigo-700 underline decoration-indigo-700/30 underline-offset-4 transition-colors hover:decoration-indigo-700 dark:text-indigo-300 dark:decoration-indigo-300/40 dark:hover:decoration-indigo-300 ${focusRing}`;

export const cardStyles =
  'rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.08)] dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none';

interface ExternalLinkProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'target' | 'rel'
> {
  href: string;
  children: ReactNode;
}

/** A plain link that opens in a new tab and says so to screen readers. */
export function ExternalLink({ children, ...props }: ExternalLinkProps) {
  return (
    <a {...props} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function GitHubMark({ className = 'size-4' }: { className?: string }) {
  return <Icon icon="mdi:github" className={className} aria-hidden="true" />;
}
