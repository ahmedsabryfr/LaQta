import { ArrowUpRight, Check, ShieldCheck } from 'lucide-react';
import { PROJECT_LINKS } from '../extension';
import { buttonStyles, cardStyles, ExternalLink, GitHubMark, textLink } from './primitives';

const privacyPoints = [
  'Captures and edits are processed locally in your browser. Nothing is uploaded.',
  'No account, analytics, telemetry or remotely hosted code.',
  'Installs from the Chrome Web Store make no network requests.',
];

const projectLinks = [
  { href: PROJECT_LINKS.newIssue, label: 'Report a bug' },
  { href: PROJECT_LINKS.security, label: 'Security policy' },
  { href: PROJECT_LINKS.license, label: 'Apache-2.0 license' },
];

const iconTile = 'grid size-11 place-items-center rounded-xl border';

function PrivacyCard() {
  return (
    <section aria-labelledby="privacy-title" className={`flex flex-col p-6 sm:p-8 ${cardStyles}`}>
      <span
        className={`${iconTile} border-emerald-700/15 bg-emerald-50 text-emerald-700 dark:border-emerald-300/20 dark:bg-emerald-400/10 dark:text-emerald-300`}
      >
        <ShieldCheck className="size-5" aria-hidden="true" />
      </span>
      <h2
        id="privacy-title"
        className="mt-5 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white"
      >
        Everything stays on your device
      </h2>
      <ul className="mt-5 space-y-3 text-[0.9375rem] leading-6 text-slate-700 dark:text-slate-300">
        {privacyPoints.map((point) => (
          <li key={point} className="flex gap-3">
            <Check
              className="mt-1 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
              aria-hidden="true"
            />
            {point}
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm leading-6 text-slate-600 dark:text-slate-400">
        Builds loaded unpacked from source check GitHub for a new release at most once a day. You
        can turn that off in settings.
      </p>
      <p className="mt-auto pt-6 text-sm">
        <ExternalLink href={PROJECT_LINKS.privacy} className={textLink}>
          Read the privacy policy
        </ExternalLink>
      </p>
    </section>
  );
}

function OpenSourceCard() {
  return (
    <section aria-labelledby="oss-title" className={`flex flex-col p-6 sm:p-8 ${cardStyles}`}>
      <span
        className={`${iconTile} border-slate-900/10 bg-slate-100 text-slate-900 dark:border-white/15 dark:bg-white/10 dark:text-white`}
      >
        <GitHubMark className="size-5" />
      </span>
      <h2
        id="oss-title"
        className="mt-5 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white"
      >
        Free and open source
      </h2>
      <p className="mt-3 text-[0.9375rem] leading-6 text-slate-700 dark:text-slate-300">
        <span translate="no">LaQta</span> is licensed under Apache-2.0. The code, the issue tracker
        and the release history are public on GitHub, and contributions are welcome.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <ExternalLink href={PROJECT_LINKS.repo} className={buttonStyles.inverse}>
          <GitHubMark />
          Star on GitHub
        </ExternalLink>
        <ExternalLink href={PROJECT_LINKS.contributing} className={buttonStyles.secondary}>
          Contributing Guide
        </ExternalLink>
      </div>
      <div className="mt-auto pt-8">
        <ul className="flex flex-wrap gap-x-6 gap-y-3 border-t border-slate-200 pt-5 text-sm dark:border-white/10">
          {projectLinks.map(({ href, label }) => (
            <li key={label}>
              <ExternalLink href={href} className={`inline-flex items-center gap-1 ${textLink}`}>
                {label}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </ExternalLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function ProjectSection() {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-5 pb-16 sm:px-8 sm:pb-24 lg:grid-cols-2">
      <PrivacyCard />
      <OpenSourceCard />
    </div>
  );
}
