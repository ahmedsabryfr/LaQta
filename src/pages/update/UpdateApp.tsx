import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { CircleCheck, Download, FolderOpen, RotateCw, TriangleAlert } from 'lucide-react';
import useSettingsStore from '@/store/settingsStore';
import { useResolvedTheme } from '@/ui/hooks/useResolvedTheme';
import { GITHUB_REPO_URL } from '@/shared/links';
import { useUpdater, type Connection, type Job } from './hooks/useUpdater';
import type { AvailableUpdate } from '@/ui/lib/updateCheck';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400';
const primaryButton = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
const secondaryButton = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10 ${focusRing}`;
const textLink = `rounded-sm text-sm font-medium text-indigo-700 underline decoration-indigo-700/30 underline-offset-4 hover:decoration-indigo-700 dark:text-indigo-300 dark:decoration-indigo-300/40 ${focusRing}`;
const display = "font-['Space_Grotesk',sans-serif]";

const logoUrl = (): string => {
  try {
    // The build hashes icon file names, so the manifest is the only place that knows the real one.
    return chrome.runtime.getURL(chrome.runtime.getManifest().icons?.['128'] ?? 'icon128.png');
  } catch {
    return 'icon128.png';
  }
};

const isSetupMode = (): boolean => new URLSearchParams(window.location.search).get('setup') === '1';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby="panel-title"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.08)] dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none sm:p-8"
    >
      <h2
        id="panel-title"
        className={`${display} text-xl font-semibold tracking-tight text-slate-950 dark:text-white`}
      >
        {title}
      </h2>
      <div className="mt-3 space-y-4 text-[0.9375rem] leading-6 text-slate-600 dark:text-slate-300">
        {children}
      </div>
    </section>
  );
}

function Notice({ tone, children }: { tone: 'warn' | 'ok'; children: ReactNode }) {
  const styles =
    tone === 'warn'
      ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100'
      : 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-100';
  const Icon = tone === 'warn' ? TriangleAlert : CircleCheck;
  return (
    <div role="status" className={`flex gap-3 rounded-xl border p-3.5 text-sm ${styles}`}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

function ManualDownload({ update }: { update: AvailableUpdate | null }) {
  const href = update?.downloadUrl ?? update?.url ?? `${GITHUB_REPO_URL}/releases/latest`;
  return (
    <p className="text-sm text-slate-600 dark:text-slate-400">
      Prefer to do it by hand?{' '}
      <a href={href} target="_blank" rel="noopener noreferrer" className={textLink}>
        Download the zip instead
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      , unzip it over your LaQta folder, then open the LaQta popup and click Restart LaQta.
    </p>
  );
}

function FolderPanel({
  connection,
  setup,
  onChoose,
  onAllow,
  onRecheck,
}: {
  connection: Connection;
  setup: boolean;
  onChoose: () => void;
  onAllow: () => void;
  onRecheck: () => void;
}) {
  switch (connection.kind) {
    case 'loading':
    case 'checking':
      return (
        <Panel title="Checking your LaQta folder">
          <p role="status">One moment.</p>
        </Panel>
      );
    case 'choose':
      return (
        <Panel title="Choose your LaQta folder">
          <p>
            Pick the folder you loaded LaQta from in Chrome. LaQta uses it only to replace its own
            files when you update.
          </p>
          <button type="button" onClick={onChoose} className={primaryButton}>
            <FolderOpen className="size-4" aria-hidden="true" />
            Choose your LaQta folder
          </button>
        </Panel>
      );
    case 'allow':
      return (
        <Panel title="Allow access to your LaQta folder">
          <p>
            {connection.blocked
              ? 'Access was blocked. Click Allow access to try again, or choose the folder again.'
              : 'Chrome needs your OK again before LaQta can update its files.'}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Chrome may offer <em>Allow on every visit</em>. Pick it to skip this step next time.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onAllow} className={primaryButton}>
              Allow access
            </button>
            <button type="button" onClick={onChoose} className={secondaryButton}>
              Choose again
            </button>
          </div>
        </Panel>
      );
    case 'wrong-folder':
      return (
        <Panel title="This isn’t the folder Chrome loads LaQta from">
          <Notice tone="warn">
            Nothing was changed. Pick the folder you chose in <b>Load unpacked</b>. You can see its
            path under LaQta in <code>chrome://extensions</code>.
          </Notice>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onChoose} className={primaryButton}>
              Choose again
            </button>
            <button type="button" onClick={onRecheck} className={secondaryButton}>
              Check again
            </button>
          </div>
        </Panel>
      );
    case 'problem':
      return (
        <Panel title="LaQta could not use that folder">
          <Notice tone="warn">{connection.message}</Notice>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onChoose} className={primaryButton}>
              Choose again
            </button>
            <button type="button" onClick={onRecheck} className={secondaryButton}>
              Try again
            </button>
          </div>
        </Panel>
      );
    case 'unsupported':
      return (
        <Panel title="One-click updates need Chrome">
          <p>
            This browser cannot give LaQta access to a folder, so it cannot update itself. Updating
            by hand works everywhere.
          </p>
        </Panel>
      );
    case 'connected':
      return setup ? (
        <Panel title="One-click updates are on">
          <Notice tone="ok">
            LaQta can now update itself in this folder. When a new version is out, click{' '}
            <b>Update now</b> in the popup.
          </Notice>
        </Panel>
      ) : null;
  }
}

const percent = (job: Extract<Job, { kind: 'downloading' }>): number | null =>
  job.progress?.total
    ? Math.min(100, Math.round((job.progress.received / job.progress.total) * 100))
    : null;

function UpdatePanel({
  update,
  job,
  onDownload,
  onInstall,
  onReset,
}: {
  update: AvailableUpdate;
  job: Job;
  onDownload: () => void;
  onInstall: (permissionsAccepted: boolean) => void;
  onReset: () => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const running = chrome.runtime.getManifest().version;

  if (!update.digest || !update.downloadUrl) {
    return (
      <Panel title={`LaQta ${update.version} is available`}>
        <Notice tone="warn">
          One-click update is off for this release because{' '}
          {update.digest
            ? 'GitHub did not list the zip'
            : 'GitHub did not give a checksum to check the download against'}
          .
        </Notice>
        <ManualDownload update={update} />
      </Panel>
    );
  }

  switch (job.kind) {
    case 'idle':
      return (
        <Panel title={`LaQta ${update.version} is available`}>
          <p>
            You have {running}. LaQta will download the release from GitHub and check it before
            changing anything.
          </p>
          <button type="button" onClick={onDownload} className={primaryButton}>
            <Download className="size-4" aria-hidden="true" />
            Download LaQta {update.version}
          </button>
        </Panel>
      );
    case 'downloading': {
      const value = percent(job);
      return (
        <Panel title={`Downloading LaQta ${update.version}`}>
          <div
            role="progressbar"
            aria-label="Download progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={value ?? undefined}
            className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
          >
            <div
              className={`h-full bg-indigo-600 transition-all dark:bg-indigo-400 ${value === null ? 'w-1/3 animate-pulse' : ''}`}
              style={value === null ? undefined : { width: `${value}%` }}
            />
          </div>
          <p role="status">{value === null ? 'Downloading…' : `${value}%`}</p>
        </Panel>
      );
    }
    case 'verifying':
      return (
        <Panel title="Checking the download">
          <p role="status">Checking the checksum, the files and the version.</p>
        </Panel>
      );
    case 'ready': {
      const { addedPermissions } = job.prepared;
      return (
        <Panel title={`Ready to install LaQta ${job.prepared.version}`}>
          <Notice tone="ok">
            The download matches GitHub’s checksum, and it is the same LaQta (same ID).
          </Notice>
          {addedPermissions.length > 0 && (
            <div className="space-y-2">
              <p className="font-medium text-slate-900 dark:text-white">
                This version asks for more access than the one you have:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {addedPermissions.map((line) => (
                  <li key={line}>
                    <code>{line}</code>
                  </li>
                ))}
              </ul>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(event) => setAccepted(event.target.checked)}
                  className="mt-1"
                />
                I allow this extra access.
              </label>
            </div>
          )}
          <button
            type="button"
            disabled={addedPermissions.length > 0 && !accepted}
            onClick={() => onInstall(accepted)}
            className={primaryButton}
          >
            <RotateCw className="size-4" aria-hidden="true" />
            Install LaQta {job.prepared.version} and restart
          </button>
        </Panel>
      );
    }
    case 'installing':
      return (
        <Panel title="Installing">
          <p role="status">Replacing LaQta’s files. Don’t close this tab.</p>
        </Panel>
      );
    case 'restarting':
      return (
        <Panel title="Restarting LaQta">
          <p role="status">LaQta will reload now and open the release notes.</p>
        </Panel>
      );
    case 'failed':
      return (
        <Panel title="The update did not finish">
          <Notice tone="warn">{job.message}</Notice>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onReset} className={primaryButton}>
              Start over
            </button>
          </div>
          <ManualDownload update={update} />
        </Panel>
      );
  }
}

export default function UpdateApp() {
  const setup = isSetupMode();
  const theme = useResolvedTheme(useSettingsStore((state) => state.settings.theme));
  const initializeSettings = useSettingsStore((state) => state.initializeSettings);
  const updater = useUpdater();

  useEffect(() => {
    void initializeSettings();
  }, [initializeSettings]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);

  const { connection, job, update, updateLoaded } = updater;
  const ready = connection.kind === 'connected';
  // No checksum to check the download against: refuse before asking for the folder.
  const noDigest = !setup && updateLoaded && update !== null && !update.digest;
  const showUpdate = !setup && ready && update !== null;
  // The manual path also works where the folder cannot be connected.
  const showManual = !setup && connection.kind === 'unsupported' && update !== null;

  return (
    <div className="min-h-screen bg-[#f7f7fb] px-4 py-10 text-slate-900 antialiased dark:bg-[#0b0c15] dark:text-slate-100">
      <main className="mx-auto max-w-xl space-y-5">
        <header className="flex items-center gap-3">
          <img src={logoUrl()} alt="" width={40} height={40} className="size-10 rounded-xl" />
          <h1 className={`${display} text-2xl font-semibold tracking-tight`}>
            {setup ? 'One-click updates' : 'Update LaQta'}
          </h1>
        </header>

        {noDigest && (
          <Panel title={`LaQta ${update.version} is available`}>
            <Notice tone="warn">
              One-click update is off for this release because GitHub did not give a checksum to
              check the download against.
            </Notice>
            <ManualDownload update={update} />
          </Panel>
        )}

        {!noDigest && (
          <>
            <FolderPanel
              connection={connection}
              setup={setup}
              onChoose={() => void updater.choose()}
              onAllow={() => void updater.allowAccess()}
              onRecheck={updater.recheck}
            />
            {showUpdate && (
              <UpdatePanel
                update={update}
                job={job}
                onDownload={() => void updater.download()}
                onInstall={(accepted) => void updater.install(accepted)}
                onReset={updater.resetJob}
              />
            )}
            {showManual && <ManualDownload update={update} />}
            {!setup && ready && updateLoaded && update === null && (
              <Panel title="LaQta is up to date">
                <p>Your folder is connected. There is no newer release right now.</p>
              </Panel>
            )}
            {!setup && !ready && update !== null && connection.kind !== 'unsupported' && (
              <ManualDownload update={update} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
