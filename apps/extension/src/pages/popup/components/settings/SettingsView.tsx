import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react/offline';
import { pickActiveSection } from '../../lib/sectionSpy';
import AboutSection from './AboutSection';
import CaptureSection from './CaptureSection';
import GeneralSection from './GeneralSection';
import OutputSection from './OutputSection';
import { FOCUS_RING } from './primitives';

const SECTIONS = [
  { id: 'output', label: 'Output' },
  { id: 'capture', label: 'Capture' },
  { id: 'general', label: 'General' },
  { id: 'about', label: 'About' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

const BODY_PADDING_TOP_PX = 16;

const readVersion = (): string => {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return '';
  }
};

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface SettingsViewProps {
  onBack: () => void;
}

/**
 * The Settings tab: a fixed header with section tabs, and one scrolling body. The popup is at
 * most 600px tall, so only the body scrolls.
 */
export default function SettingsView({ onBack }: SettingsViewProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('output');
  const version = readVersion();
  // Set by a tab click and cleared by the next user scroll (wheel, touch, keys, scrollbar). While
  // set, the scroll events of the click's own scroll, including a clamp at the maximum scroll,
  // cannot move the highlight off the clicked tab.
  const isPinnedToClickedTab = useRef(false);
  const releasePin = useCallback(() => {
    isPinnedToClickedTab.current = false;
  }, []);

  const sectionElements = useCallback((): HTMLElement[] => {
    const body = bodyRef.current;
    return body ? Array.from(body.querySelectorAll<HTMLElement>('[data-section]')) : [];
  }, []);

  const updateActiveSection = useCallback(() => {
    const body = bodyRef.current;
    if (!body || isPinnedToClickedTab.current) return;
    const next = pickActiveSection(
      sectionElements().map((element) => ({
        id: element.dataset.section ?? '',
        top: element.offsetTop,
      })),
      body.scrollTop,
      body.clientHeight,
      body.scrollHeight
    );
    if (next) setActiveSection(next as SectionId);
  }, [sectionElements]);

  useEffect(() => {
    updateActiveSection();
  }, [updateActiveSection]);

  const goTo = (id: SectionId) => {
    const body = bodyRef.current;
    const target = sectionElements().find((element) => element.dataset.section === id);
    if (!body || !target) return;
    setActiveSection(id);
    isPinnedToClickedTab.current = true;
    const top = Math.max(0, target.offsetTop - BODY_PADDING_TOP_PX);
    body.scrollTo({
      top,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  return (
    <main className="flex h-[600px] flex-col bg-slate-50 text-slate-900 animate-in fade-in slide-in-from-right-4 duration-200 motion-reduce:animate-none dark:bg-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-10 shrink-0 border-b border-slate-200 bg-slate-50 px-5 pt-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to capture"
            title="Back to capture"
            className={`-ml-1.5 grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 ${FOCUS_RING}`}
          >
            <Icon icon="mdi:arrow-left" width="20" height="20" aria-hidden="true" />
          </button>
          <h1 className="flex-1 text-[19px] font-bold">Settings</h1>
          {version && (
            <span className="rounded-md border border-slate-200 px-[7px] py-0.5 font-mono text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-400">
              v{version}
            </span>
          )}
        </div>
        <nav aria-label="Settings sections" className="mt-3 flex gap-1">
          {SECTIONS.map((section) => {
            const isActive = section.id === activeSection;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => goTo(section.id)}
                aria-current={isActive ? 'true' : undefined}
                className={`border-b-2 px-2.5 pb-2.5 pt-2 text-xs font-semibold ${FOCUS_RING} ${
                  isActive
                    ? 'border-indigo-600 text-indigo-700 dark:border-indigo-500 dark:text-indigo-300'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {section.label}
              </button>
            );
          })}
        </nav>
      </header>
      <div className="relative min-h-0 flex-1">
        <div
          ref={bodyRef}
          onScroll={updateActiveSection}
          // The user took over, so the spy may follow the scroll again.
          onWheel={releasePin}
          onTouchStart={releasePin}
          onKeyDown={releasePin}
          onPointerDown={releasePin}
          className="relative h-full overflow-y-auto px-5 pb-6 pt-4 [scrollbar-width:thin]"
        >
          <OutputSection />
          <CaptureSection />
          <GeneralSection />
          <AboutSection />
        </div>
        {/* Bottom fade. An overlay rather than a CSS mask, so the fixed-position dialogs the
            sections open are not clipped by it. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-slate-50 to-transparent dark:from-slate-900"
        />
      </div>
    </main>
  );
}
