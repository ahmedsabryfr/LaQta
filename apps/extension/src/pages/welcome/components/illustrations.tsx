import {
  Crop,
  EllipsisVertical,
  EyeOff,
  Hash,
  MousePointer2,
  MoveUpRight,
  Pin,
  Puzzle,
  Square,
  Type,
} from 'lucide-react';

/**
 * Chrome's toolbar with the Extensions (puzzle-piece) menu open and the pin next to LaQta.
 * Decorative: the step text says the same thing.
 */
export function PinIllustration({ logoUrl }: { logoUrl: string }) {
  return (
    <div aria-hidden="true" className="relative h-40 w-full max-w-[18rem]">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 shadow-sm dark:border-white/10 dark:bg-slate-900">
        <span className="flex gap-1">
          <span className="size-2 rounded-full bg-slate-300 dark:bg-white/20" />
          <span className="size-2 rounded-full bg-slate-300 dark:bg-white/20" />
          <span className="size-2 rounded-full bg-slate-300 dark:bg-white/20" />
        </span>
        <span className="h-5 flex-1 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
        <span className="grid size-7 place-items-center rounded-full bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500 dark:bg-indigo-400/15 dark:text-indigo-200 dark:ring-indigo-400">
          <Puzzle className="size-4" />
        </span>
        <EllipsisVertical className="size-4 text-slate-400 dark:text-slate-500" />
      </div>

      <div className="absolute right-6 top-12 w-52 rounded-lg border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/10 dark:border-white/10 dark:bg-slate-900 dark:shadow-black/40">
        <p className="px-1.5 pb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          Extensions
        </p>
        <div className="flex items-center gap-2 rounded-md bg-slate-100 px-1.5 py-1.5 dark:bg-white/[0.07]">
          <img src={logoUrl} alt="" width={16} height={16} className="size-4" />
          <span className="text-xs font-medium text-slate-800 dark:text-slate-100">LaQta</span>
          <span className="ml-auto grid size-6 place-items-center rounded-full bg-indigo-600 text-white">
            <Pin className="size-3.5" />
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2 px-1.5 py-1.5">
          <span className="size-4 rounded bg-slate-200 dark:bg-white/10" />
          <span className="h-2 w-16 rounded-full bg-slate-200 dark:bg-white/10" />
        </div>
        <MousePointer2 className="absolute -bottom-1 right-0 size-5 fill-white stroke-slate-900 drop-shadow dark:fill-slate-900 dark:stroke-white" />
      </div>
    </div>
  );
}

const editorTools = [
  { icon: MousePointer2, active: false },
  { icon: Square, active: false },
  { icon: MoveUpRight, active: true },
  { icon: Type, active: false },
  { icon: Hash, active: false },
  { icon: EyeOff, active: false },
  { icon: Crop, active: false },
];

/** A miniature of the editor: tool rail plus a marked-up capture. Decorative. */
export function EditorIllustration() {
  return (
    <div aria-hidden="true" className="w-full max-w-[18rem]">
      <div className="flex justify-between rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-white/10 dark:bg-slate-900">
        {editorTools.map(({ icon: ToolIcon, active }, index) => (
          <span
            key={index}
            className={`grid size-7 place-items-center rounded-md ${
              active ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ToolIcon className="size-3.5" />
          </span>
        ))}
      </div>
      <div className="relative mt-3 h-24 overflow-hidden rounded-lg border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900">
        <span className="block h-2 w-24 rounded-full bg-slate-200 dark:bg-white/10" />
        <span className="mt-2 block h-2 w-40 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
        <span className="mt-1.5 block h-2 w-32 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
        <span className="absolute bottom-3 left-3 h-8 w-28 rounded-md border-2 border-indigo-500 bg-indigo-500/10 dark:border-indigo-400" />
        <span className="absolute bottom-8 left-[7.4rem] grid size-5 place-items-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
          1
        </span>
        <svg
          className="absolute right-4 top-3 h-14 w-20 text-indigo-600 dark:text-indigo-400"
          viewBox="0 0 80 56"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M74 6 C 54 10, 34 22, 16 44" />
          <path d="M16 32 L 14 46 L 28 44" />
        </svg>
      </div>
    </div>
  );
}
