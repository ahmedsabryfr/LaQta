// The editor with nothing open: start an edit (drop, paste, open), combine images, or reopen one
// of the recent edits kept on this device.
import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { ClipboardPaste, ImageIcon, LayoutGrid, X } from 'lucide-react';
import type { RecentEdit } from './hooks/useRecentEdits';
import { SESSION_RETENTION } from './utils/editorSession';
import { formatBytes, formatRecentDetail, formatRecentSource } from './utils/recentEdits';

const MOD =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
const KEPT_DAYS = Math.round((SESSION_RETENTION.maxAgeMs ?? 0) / (24 * 60 * 60 * 1000));

const secondaryButton =
  'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const primaryButton =
  'inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:ring-offset-slate-950';

interface StartScreenProps {
  onFilesPick: (files: FileList | File[], options?: { combine?: boolean }) => void;
  onPaste: () => void;
  recent: {
    items: RecentEdit[];
    isLoading: boolean;
    now: number;
    totalBytes: number;
    onOpen: (id: string) => void;
    onRemove: (id: string) => void;
    onClearAll: () => void;
  };
}

const RecentCard = ({
  item,
  now,
  onOpen,
  onRemove,
}: {
  item: RecentEdit;
  now: number;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}) => {
  const { summary, thumbnailUrl, isOpenElsewhere } = item;
  const source = formatRecentSource(summary);
  return (
    <li className="group relative" data-recent-id={summary.id}>
      <button
        type="button"
        onClick={() => onOpen(summary.id)}
        title={`${summary.title} · ${formatBytes(summary.byteSize)} on disk`}
        className="flex w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/60"
      >
        <span className="relative block h-32 w-full bg-slate-50 dark:bg-slate-800/60">
          {thumbnailUrl ? (
            <img
              src={thumbnailUrl}
              alt=""
              className="h-full w-full object-cover object-top"
              draggable={false}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-slate-300 dark:text-slate-600">
              <ImageIcon className="h-8 w-8" aria-hidden="true" />
            </span>
          )}
          {isOpenElsewhere && (
            <span className="absolute bottom-2 left-2 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
              Open in another tab
            </span>
          )}
        </span>
        <span className="block px-3 py-2.5">
          <span className="block truncate text-[13px] font-medium text-slate-800 dark:text-slate-100">
            {summary.title}
          </span>
          {source && (
            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
              {source}
            </span>
          )}
          <span className="block truncate text-xs text-slate-400 dark:text-slate-500">
            {formatRecentDetail(summary, now)}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => onRemove(summary.id)}
        aria-label={`Remove ${summary.title} from recent edits`}
        title="Remove from recent edits"
        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 text-slate-600 opacity-0 shadow-sm ring-1 ring-slate-200 transition group-hover:opacity-100 hover:bg-white hover:text-slate-900 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-slate-900/90 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-900 dark:hover:text-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
};

const StartScreen = ({ onFilesPick, onPaste, recent }: StartScreenProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const openInputRef = useRef<HTMLInputElement | null>(null);
  const combineInputRef = useRef<HTMLInputElement | null>(null);
  const { items, isLoading, now, totalBytes, onOpen, onRemove, onClearAll } = recent;
  const canClear = items.some((item) => !item.isOpenElsewhere);

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) onFilesPick(event.dataTransfer.files);
  };

  return (
    <div
      className="h-full overflow-auto"
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
      }}
      onDrop={handleDrop}
      data-testid="start-screen"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-7 px-6 py-8 sm:px-10">
        <div className="flex flex-col gap-3.5 lg:flex-row">
          <section
            aria-label="Start an edit"
            className={`flex flex-[1.8] flex-wrap items-center gap-4 rounded-2xl border-[1.5px] border-dashed p-6 transition ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/15'
                : 'border-indigo-200 bg-white dark:border-indigo-500/40 dark:bg-slate-900'
            }`}
          >
            <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <ImageIcon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isDragging ? 'Drop to start editing' : 'Drop, paste or open an image'}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                PNG, JPEG, WebP ·{' '}
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {MOD} V
                </kbd>{' '}
                pastes from the clipboard
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" className={secondaryButton} onClick={onPaste}>
                <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                Paste
              </button>
              <button
                type="button"
                className={primaryButton}
                onClick={() => openInputRef.current?.click()}
              >
                Open…
              </button>
            </div>
            <input
              ref={openInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              data-testid="open-file-input"
              onChange={(event) => {
                if (event.target.files?.length) onFilesPick(event.target.files);
                event.target.value = '';
              }}
            />
          </section>

          <button
            type="button"
            onClick={() => combineInputRef.current?.click()}
            className="flex flex-1 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-6 text-left transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/60"
          >
            <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <LayoutGrid className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-base font-semibold text-slate-900 dark:text-slate-100">
                Combine images
              </span>
              <span className="mt-0.5 block text-[12.5px] text-slate-500 dark:text-slate-400">
                Stack, grid, before/after
              </span>
            </span>
          </button>
          <input
            ref={combineInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            data-testid="combine-file-input"
            onChange={(event) => {
              if (event.target.files?.length) onFilesPick(event.target.files, { combine: true });
              event.target.value = '';
            }}
          />
        </div>

        <section aria-labelledby="recent-edits-heading">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2
              id="recent-edits-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Recent edits
            </h2>
            <span className="text-xs text-slate-400 dark:text-slate-500">
              Stored on this device · kept for {KEPT_DAYS} days
              {items.length > 0 && ` · ${formatBytes(totalBytes)}`}
            </span>
            <span className="flex-1" />
            {canClear && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-md px-1.5 py-0.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
              >
                Clear all
              </button>
            )}
          </div>

          {items.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-4">
              {items.map((item) => (
                <RecentCard
                  key={item.summary.id}
                  item={item}
                  now={now}
                  onOpen={onOpen}
                  onRemove={onRemove}
                />
              ))}
            </ul>
          ) : (
            !isLoading && (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
                No recent edits. Images you open in the editor show up here for {KEPT_DAYS} days.
              </p>
            )
          )}
        </section>
      </div>
    </div>
  );
};

export default StartScreen;
