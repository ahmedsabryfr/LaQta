import Hero from './components/Hero';
import OneClickUpdatesCard from './components/OneClickUpdatesCard';
import ProjectSection from './components/ProjectSection';
import SetupSteps from './components/SetupSteps';
import WelcomeFooter from './components/WelcomeFooter';
import WelcomeHeader from './components/WelcomeHeader';
import { focusRing } from './components/primitives';
import {
  resolveEditorUrl,
  resolveLogoUrl,
  resolveReleaseNotesUrl,
  resolveVersion,
} from './extension';
import { useWelcomeTheme } from './hooks/useWelcomeTheme';

const logoUrl = resolveLogoUrl();
const editorUrl = resolveEditorUrl();
const releaseNotesUrl = resolveReleaseNotesUrl();
const version = resolveVersion();

/** First-run page, opened once by the background on a fresh install (not on updates). */
export default function WelcomePage() {
  useWelcomeTheme();

  return (
    <div className="relative isolate min-h-screen overflow-x-clip bg-[#f7f7fb] text-slate-900 antialiased dark:bg-[#0b0c15] dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46rem]"
      >
        <div className="wl-dots absolute inset-0" />
        <div className="absolute -top-48 left-[12%] h-[30rem] w-[44rem] max-w-full rounded-full bg-indigo-400/20 blur-3xl dark:bg-indigo-500/[0.14]" />
      </div>

      <a
        href="#main"
        className={`sr-only rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 ${focusRing}`}
      >
        Skip to content
      </a>

      <WelcomeHeader logoUrl={logoUrl} version={version} />

      <main id="main">
        <Hero />
        <SetupSteps logoUrl={logoUrl} editorUrl={editorUrl} />
        {/* Written inline so Parcel removes the card, and the updater code behind it, from the store build. */}
        {process.env.LAQTA_CHANNEL === 'github' && <OneClickUpdatesCard />}
        <ProjectSection />
      </main>

      <WelcomeFooter logoUrl={logoUrl} version={version} releaseNotesUrl={releaseNotesUrl} />
    </div>
  );
}
