import type { ReactNode } from 'react';
import { ArrowUpRight, CircleCheck, Keyboard } from 'lucide-react';
import { useCaptureShortcuts } from '@/ui/hooks/useCaptureShortcuts';
import { hasUnsetShortcuts, openShortcutSettings } from '@/ui/lib/shortcuts';
import { usePinnedState } from '../hooks/usePinnedState';
import { EditorIllustration, PinIllustration } from './illustrations';
import ShortcutList from './ShortcutList';
import { buttonStyles, cardStyles, display, ExternalLink } from './primitives';

interface StepProps {
  number: number;
  title: string;
  visual: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}

function Step({ number, title, visual, children, action }: StepProps) {
  return (
    <li className={`flex flex-col overflow-hidden ${cardStyles}`}>
      <div className="flex h-48 items-center justify-center border-b border-slate-200/80 bg-slate-50 px-5 dark:border-white/[0.06] dark:bg-white/[0.02]">
        {visual}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <p
          className={`${display} text-sm font-semibold tabular-nums text-indigo-700 dark:text-indigo-300`}
        >
          Step {number}
        </p>
        <h3
          className={`${display} mt-1 text-xl font-semibold tracking-tight text-slate-950 dark:text-white`}
        >
          {title}
        </h3>
        <div className="mt-2 text-[0.9375rem] leading-6 text-slate-600 dark:text-slate-400">
          {children}
        </div>
        {action && <div className="mt-auto pt-6">{action}</div>}
      </div>
    </li>
  );
}

function PinnedStatus() {
  const pinned = usePinnedState();
  return (
    <p role="status" className="min-h-10 text-sm font-medium">
      {pinned === true && (
        <span className="inline-flex min-h-10 items-center gap-2 text-emerald-700 dark:text-emerald-300">
          <CircleCheck className="size-4" aria-hidden="true" />
          Pinned. You’re all set.
        </span>
      )}
      {pinned === false && (
        <span className="inline-flex min-h-10 items-center text-slate-600 dark:text-slate-400">
          Not pinned yet
        </span>
      )}
    </p>
  );
}

interface SetupStepsProps {
  logoUrl: string;
  editorUrl: string;
}

export default function SetupSteps({ logoUrl, editorUrl }: SetupStepsProps) {
  const shortcuts = useCaptureShortcuts();

  return (
    <section
      aria-labelledby="setup-title"
      className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 sm:pb-24"
    >
      <div className="max-w-2xl">
        <p
          className={`${display} text-sm font-semibold uppercase tracking-[0.14em] text-indigo-700 dark:text-indigo-300`}
        >
          Quick start
        </p>
        <h2
          id="setup-title"
          className="mt-2 text-3xl font-semibold tracking-tight text-balance text-slate-950 sm:text-4xl dark:text-white"
        >
          Your first capture in three steps
        </h2>
      </div>

      <ol className="mt-10 grid gap-6 lg:grid-cols-3">
        <Step
          number={1}
          title="Pin LaQta to your toolbar"
          visual={<PinIllustration logoUrl={logoUrl} />}
          action={<PinnedStatus />}
        >
          Click the puzzle-piece{' '}
          <strong className="font-semibold text-slate-800 dark:text-slate-200">Extensions</strong>{' '}
          icon at the right of Chrome’s toolbar, then the pin next to{' '}
          <span translate="no">LaQta</span>. Its icon then stays one click away.
        </Step>

        <Step
          number={2}
          title="Take your first capture"
          visual={<ShortcutList shortcuts={shortcuts} />}
          action={
            <button type="button" onClick={openShortcutSettings} className={buttonStyles.secondary}>
              <Keyboard className="size-4" aria-hidden="true" />
              {hasUnsetShortcuts(shortcuts) ? 'Set shortcuts in Chrome' : 'Change Shortcuts'}
            </button>
          }
        >
          Open any website and press a shortcut, or click the <span translate="no">LaQta</span> icon
          and choose Viewport, Full Page, Element or Region.
        </Step>

        <Step
          number={3}
          title="Mark it up in the editor"
          visual={<EditorIllustration />}
          action={
            <ExternalLink href={editorUrl} className={buttonStyles.primary}>
              Open the Editor
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </ExternalLink>
          }
        >
          After a capture, choose{' '}
          <strong className="font-semibold text-slate-800 dark:text-slate-200">Edit</strong>. Or
          open it now to mark up any image from your device with arrows, text, callouts and blur.
        </Step>
      </ol>
    </section>
  );
}
