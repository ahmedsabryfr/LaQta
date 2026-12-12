import { useEffect } from 'react';
import {
  Pencil,
  FolderOpen,
  Zap,
  ShieldCheck,
  PenLine,
  MoveRight,
  Square,
  Type,
  Hash,
  EyeOff,
  Highlighter,
  Crop,
  Circle,
  Minus,
  AlignLeft,
  Eraser,
  Pipette,
  ArrowUpRight,
  ScanLine,
  Frame,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import { Icon } from '@iconify/react/offline';
import useSettingsStore from '@/store/settingsStore';
import { changelog, type ChangeTag, type FeatureGridItem } from '@/data/changelog';
import { useConfetti } from '@/ui/hooks/useConfetti';
import SupportPills from '@/ui/components/SupportPills';
import { useResolvedTheme } from '@/ui/hooks/useResolvedTheme';

/* ─── constants ─── */

const tagStyles: Record<ChangeTag, string> = {
  added: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  fixed: 'bg-amber-100  text-amber-700  dark:bg-amber-900/30  dark:text-amber-400',
  changed: 'bg-sky-100    text-sky-700    dark:bg-sky-900/30    dark:text-sky-400',
  removed: 'bg-rose-100   text-rose-700   dark:bg-rose-900/30   dark:text-rose-400',
};

const tagLabels: Record<ChangeTag, string> = {
  added: 'Added',
  fixed: 'Fixed',
  changed: 'Changed',
  removed: 'Removed',
};

const gridIconMap: Record<string, LucideIcon> = {
  FolderOpen,
  Zap,
  ShieldCheck,
};

/* ─── orbit icons ─── */

const orbitIcons: LucideIcon[] = [
  PenLine,
  MoveRight,
  Square,
  Type,
  Hash,
  EyeOff,
  Highlighter,
  Crop,
  Circle,
  Minus,
  AlignLeft,
  Eraser,
  Pipette,
  ArrowUpRight,
  ScanLine,
  Frame,
];

const animVariants = ['rn-float', 'rn-float-r', 'rn-float-s'];

// Distribute N points evenly (by arc length) along a rounded rectangle,
// centered at origin, clockwise from top-center.
function roundedRectPoints(
  n: number,
  hw: number,
  hh: number, // half-width, half-height of the path
  r: number // corner radius
): Array<{ x: number; y: number }> {
  const sw = 2 * (hw - r); // straight horizontal segment length
  const sh = 2 * (hh - r); // straight vertical segment length
  const ca = (Math.PI / 2) * r; // arc length of one 90° corner
  const perimeter = 2 * (sw + sh) + 4 * ca;

  // offset so index 0 starts at top-center (0, -hh)
  const startOffset = sw / 2;

  const points: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < n; i++) {
    const t = ((i / n) * perimeter + startOffset) % perimeter;

    let x = 0,
      y = 0;

    if (t < sw) {
      // top edge →
      x = -hw + r + t;
      y = -hh;
    } else if (t < sw + ca) {
      // top-right corner
      const a = -Math.PI / 2 + ((t - sw) / ca) * (Math.PI / 2);
      x = hw - r + r * Math.cos(a);
      y = -hh + r + r * Math.sin(a);
    } else if (t < sw + ca + sh) {
      // right edge ↓
      x = hw;
      y = -hh + r + (t - sw - ca);
    } else if (t < sw + 2 * ca + sh) {
      // bottom-right corner
      const a = ((t - sw - ca - sh) / ca) * (Math.PI / 2);
      x = hw - r + r * Math.cos(a);
      y = hh - r + r * Math.sin(a);
    } else if (t < 2 * sw + 2 * ca + sh) {
      // bottom edge ←
      x = hw - r - (t - sw - 2 * ca - sh);
      y = hh;
    } else if (t < 2 * sw + 3 * ca + sh) {
      // bottom-left corner
      const a = Math.PI / 2 + ((t - 2 * sw - 2 * ca - sh) / ca) * (Math.PI / 2);
      x = -hw + r + r * Math.cos(a);
      y = hh - r + r * Math.sin(a);
    } else if (t < 2 * sw + 3 * ca + 2 * sh) {
      // left edge ↑
      x = -hw;
      y = hh - r - (t - 2 * sw - 3 * ca - sh);
    } else {
      // top-left corner
      const a = Math.PI + ((t - 2 * sw - 3 * ca - 2 * sh) / ca) * (Math.PI / 2);
      x = -hw + r + r * Math.cos(a);
      y = -hh + r + r * Math.sin(a);
    }

    points.push({ x, y });
  }

  return points;
}

/* ─── helpers ─── */

const openEditor = async (): Promise<void> => {
  try {
    if (chrome.runtime?.openOptionsPage) {
      await chrome.runtime.openOptionsPage();
      return;
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL('editor.html'), active: true });
  } catch (error) {
    console.error('Could not open the editor:', error);
  }
};

/* ─── sub-components ─── */

function SpotlightOrbit() {
  // Outer rounded-rect mirrors the card shape.
  // Card ≈ 624px wide × 246px tall, rounded-2xl (16px radius).
  // We offset outward by GAP so icons sit just outside the card edge.
  const CARD_HW = 312;
  const CARD_HH = 123;
  const GAP = 75;
  const hw = CARD_HW + GAP;
  const hh = CARD_HH + GAP;
  const r = 16 + GAP; // card corner radius + gap

  const points = roundedRectPoints(orbitIcons.length, hw, hh, r);

  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-visible">
      <style>{`
        @keyframes rn-float {
          0%, 100% { transform: translateY(0px) rotate(-5deg); }
          50%       { transform: translateY(-7px) rotate(5deg); }
        }
        @keyframes rn-float-r {
          0%, 100% { transform: translateY(0px) rotate(5deg); }
          50%       { transform: translateY(-6px) rotate(-5deg); }
        }
        @keyframes rn-float-s {
          0%, 100% { transform: translateY(0px) rotate(-3deg); }
          50%       { transform: translateY(-5px) rotate(3deg); }
        }
        .rn-float   { animation: rn-float   5s ease-in-out infinite; }
        .rn-float-r { animation: rn-float-r 6s ease-in-out infinite; }
        .rn-float-s { animation: rn-float-s 7s ease-in-out infinite; }
      `}</style>

      {orbitIcons.map((IconComp, i) => {
        const { x, y } = points[i];
        const delay = `${(i * 0.25).toFixed(2)}s`;
        const variant = animVariants[i % 3];

        return (
          <div key={i} className="absolute" style={{ transform: `translate(${x}px, ${y}px)` }}>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center
                          bg-slate-800/70 border border-violet-500/25
                          shadow-lg shadow-slate-900/40 ${variant}`}
              style={{ animationDelay: delay }}
            >
              <IconComp className="w-4 h-4 text-violet-400" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FeatureCard({ item }: { item: FeatureGridItem }) {
  const IconComponent = gridIconMap[item.iconName];
  return (
    <div
      className="p-4 rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm
                    dark:border-slate-700/60 dark:bg-slate-800/60
                    flex flex-col gap-2.5"
    >
      {IconComponent && (
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center
                        bg-indigo-50 dark:bg-indigo-900/30"
        >
          <IconComponent className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
        </div>
      )}
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.title}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        {item.description}
      </p>
    </div>
  );
}

/* ─── main ─── */

export default function ReleaseNotesApp() {
  const theme = useResolvedTheme(useSettingsStore((s) => s.settings.theme));
  const initializeSettings = useSettingsStore((s) => s.initializeSettings);
  const currentVersion = chrome.runtime.getManifest().version;
  useConfetti('celebration');

  useEffect(() => {
    void initializeSettings();
  }, [initializeSettings]);

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-50">
        <div className="mx-auto max-w-2xl px-6 py-12">
          {/* ── Header ── */}
          <div className="mb-10">
            <div className="mb-2 flex items-center gap-3">
              <h1
                className="bg-gradient-to-r from-indigo-500 to-indigo-600 bg-clip-text
                             text-3xl font-bold text-transparent
                             dark:from-indigo-400 dark:to-indigo-500"
              >
                LaQta
              </h1>
              <span
                className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold
                               text-white dark:bg-indigo-500"
              >
                v{currentVersion}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">What's new in LaQta</p>
          </div>

          {changelog.map((entry) => (
            <div key={entry.version} className="space-y-8">
              {/* ── Spotlight + orbit wrapper ── */}
              {entry.spotlight && (
                <div className="relative flex items-center justify-center min-h-[420px]">
                  <SpotlightOrbit />

                  {/* Card */}
                  <div
                    className="relative z-10 w-full overflow-hidden rounded-2xl
                                  bg-gradient-to-br from-slate-800 to-slate-900
                                  border border-slate-700/60 shadow-xl"
                  >
                    <div
                      className="absolute -top-16 -left-16 w-64 h-64 rounded-full opacity-20 pointer-events-none"
                      style={{ background: 'radial-gradient(circle, #8b5cf6 0%, transparent 70%)' }}
                    />

                    <div className="relative p-6 sm:p-8 flex flex-col gap-4">
                      <div
                        className="inline-flex w-fit items-center gap-1.5 rounded-full
                                      bg-violet-500/10 border border-violet-500/30 px-3 py-1"
                      >
                        <Pencil className="w-3 h-3 text-violet-400" />
                        <span className="text-[11px] font-semibold text-violet-400 uppercase tracking-wide">
                          {entry.spotlight.badge}
                        </span>
                      </div>

                      <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                        {entry.spotlight.title}
                      </h2>

                      <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
                        {entry.spotlight.description}
                      </p>

                      <button
                        onClick={() => void openEditor()}
                        className="inline-flex w-fit items-center gap-2 px-4 py-2 rounded-xl
                                   text-white font-semibold text-sm
                                   shadow-lg shadow-violet-500/25
                                   hover:-translate-y-0.5 hover:shadow-violet-500/40
                                   active:translate-y-0 transition-all duration-200"
                        style={{ background: 'linear-gradient(135deg, #7c3aed, #8b5cf6)' }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Open Editor
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ── Feature Grid ── */}
              {entry.featureGrid && entry.featureGrid.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {entry.featureGrid.map((item, i) => (
                    <FeatureCard key={i} item={item} />
                  ))}
                </div>
              )}

              {/* ── Changelog ── */}
              <div>
                <div className="flex items-center gap-3 mb-5">
                  <span
                    className="text-xs font-semibold uppercase tracking-widest
                                   text-slate-400 dark:text-slate-500"
                  >
                    Full Changelog
                  </span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700/60" />
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {new Date(entry.date).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </div>

                <ul className="space-y-2.5">
                  {entry.fullNotes.map((change, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-sm
                                           text-slate-600 dark:text-slate-300"
                    >
                      <span
                        className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5
                                        text-[10px] font-semibold leading-none
                                        ${tagStyles[change.tag]}`}
                      >
                        {tagLabels[change.tag]}
                      </span>
                      <span>{change.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}

          {/* ── Footer ── */}
          <div className="mt-12 text-center text-xs text-slate-400 dark:text-slate-500">
            <Icon
              icon="line-md:heart-filled"
              width="14"
              height="14"
              className="mr-1 inline-block text-rose-400"
            />
            Made with care by the LaQta team
            <SupportPills className="mt-3" />
          </div>
        </div>
      </div>
    </div>
  );
}
