import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Scale, ShieldCheck, UserRoundX } from 'lucide-react';
import { useHeroConfetti } from '../hooks/useHeroConfetti';

const readViewport = () => ({ width: window.innerWidth, height: window.innerHeight });

/** The live size of this tab, shown on the capture marquee like a region selection would. */
function useViewportSize() {
  const [size, setSize] = useState(readViewport);
  useEffect(() => {
    const onResize = () => setSize(readViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}

const handle =
  'absolute size-2 border-[1.5px] border-indigo-600 bg-white dark:border-indigo-400 dark:bg-[#0b0c15]';

/** Dashed selection box drawn around the headline, with corner handles and a size label. */
function CaptureMarquee() {
  const { width, height } = useViewportSize();
  return (
    <div
      aria-hidden="true"
      className="wl-marquee pointer-events-none absolute -inset-x-3 -inset-y-2 border-[1.5px] border-dashed border-indigo-500/80 bg-indigo-500/[0.04] sm:-inset-x-5 sm:-inset-y-4 dark:border-indigo-400/70 dark:bg-indigo-400/[0.05]"
    >
      <span className={`${handle} -left-[5px] -top-[5px]`} />
      <span className={`${handle} -right-[5px] -top-[5px]`} />
      <span className={`${handle} -bottom-[5px] -left-[5px]`} />
      <span className={`${handle} -bottom-[5px] -right-[5px]`} />
      <span className="wl-marquee-label absolute -top-8 left-0 rounded-md bg-indigo-600 px-2 py-0.5 text-xs font-medium tabular-nums text-white">
        {width} × {height}
      </span>
    </div>
  );
}

const highlights = [
  { icon: Scale, text: 'Free and open source · Apache-2.0' },
  { icon: ShieldCheck, text: 'Everything stays on your device' },
  { icon: UserRoundX, text: 'No account, no telemetry' },
];

export default function Hero() {
  const confettiCanvas = useRef<HTMLCanvasElement>(null);
  useHeroConfetti(confettiCanvas);

  return (
    <section aria-labelledby="welcome-title" className="relative">
      <canvas
        ref={confettiCanvas}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 size-full"
      />
      <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-6 sm:px-8 sm:pb-24 sm:pt-12">
        <p className="wl-reveal inline-flex items-center gap-2 rounded-full border border-emerald-700/15 bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800 dark:border-emerald-300/20 dark:bg-emerald-400/10 dark:text-emerald-200">
          <CircleCheck className="size-4" aria-hidden="true" />
          <span>
            <span translate="no">LaQta</span> is installed
          </span>
        </p>

        <div className="relative mt-16 w-fit max-w-full">
          <h1
            id="welcome-title"
            className="text-[2.75rem] font-semibold leading-[1.04] tracking-[-0.035em] text-slate-950 sm:text-6xl lg:text-7xl dark:text-white"
          >
            <span className="sm:block">Capture the web,</span>{' '}
            <span className="block text-indigo-600 dark:text-indigo-400">pixel for pixel.</span>
          </h1>
          <CaptureMarquee />
        </div>

        <p
          className="wl-reveal mt-9 max-w-2xl text-lg leading-8 text-pretty text-slate-600 dark:text-slate-300"
          style={{ ['--wl-delay' as string]: '120ms' }}
        >
          High-quality screenshots of the visible area, a full page, one element or a region you
          draw, with an editor to mark them up, all inside your browser. Three short steps below get
          you set up.
        </p>

        <ul
          className="wl-reveal mt-8 flex flex-col gap-3 text-sm font-medium text-slate-700 sm:flex-row sm:flex-wrap sm:gap-x-7 dark:text-slate-300"
          style={{ ['--wl-delay' as string]: '220ms' }}
        >
          {highlights.map(({ icon: ItemIcon, text }) => (
            <li key={text} className="flex items-center gap-2">
              <ItemIcon
                className="size-4 shrink-0 text-indigo-600 dark:text-indigo-400"
                aria-hidden="true"
              />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
