import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  ListOrdered,
  Rows3,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  MultiImageCompositionSettings,
  MultiImageItem,
  MultiImageLayout,
} from '@/types/annotation';

const LAYOUT_OPTIONS: Array<{
  id: MultiImageLayout;
  label: string;
  description: string;
  icon: typeof Rows3;
}> = [
  {
    id: 'vertical-stack',
    label: 'Stack',
    description: 'Best for step-by-step screenshots.',
    icon: Rows3,
  },
  {
    id: 'grid-2',
    label: '2-column',
    description: 'Good for comparisons.',
    icon: LayoutGrid,
  },
  {
    id: 'auto-grid',
    label: 'Auto grid',
    description: 'Balances mixed image sets.',
    icon: Sparkles,
  },
  {
    id: 'before-after',
    label: 'Before / After',
    description: 'Focused two-image comparison.',
    icon: ListOrdered,
  },
  {
    id: 'hero',
    label: 'Hero',
    description: 'One lead image with supporting shots.',
    icon: ImagePlus,
  },
];

interface MultiImageArrangeStepProps {
  items: MultiImageItem[];
  settings: MultiImageCompositionSettings;
  isComposing?: boolean;
  onSettingsChange: (settings: MultiImageCompositionSettings) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveItem: (id: string) => void;
  onReorderItems: (fromIndex: number, toIndex: number) => void;
  onMoveItem: (id: string, toIndex: number) => void;
  onStartEditing: () => void;
  onCancel?: () => void;
}

const formatImageSize = (item: MultiImageItem) =>
  `${Math.round(item.width)} x ${Math.round(item.height)}`;

const MultiImageArrangeStep = ({
  items,
  settings,
  isComposing = false,
  onSettingsChange,
  onAddFiles,
  onRemoveItem,
  onReorderItems,
  onMoveItem,
  onStartEditing,
  onCancel,
}: MultiImageArrangeStepProps) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [liveMessage, setLiveMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedLayout = useMemo(
    () => LAYOUT_OPTIONS.find((option) => option.id === settings.layout) ?? LAYOUT_OPTIONS[0],
    [settings.layout]
  );

  const updateSettings = (updates: Partial<MultiImageCompositionSettings>) => {
    onSettingsChange({ ...settings, ...updates });
  };

  const moveItem = (item: MultiImageItem, index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= items.length) return;
    onMoveItem(item.id, nextIndex);
    setLiveMessage(
      `Moved ${item.filename || `image ${index + 1}`} to position ${nextIndex + 1} of ${items.length}.`
    );
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      setDropIndex(null);
      return;
    }

    onReorderItems(dragIndex, targetIndex);
    setLiveMessage(`Moved image to position ${targetIndex + 1} of ${items.length}.`);
    setDragIndex(null);
    setDropIndex(null);
  };

  return (
    <main className="min-h-0 flex-1 overflow-auto bg-slate-100 p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400">
              Arrange Images
            </p>
            <h1 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
              Build the image board before annotation
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Reorder screenshots, pick a card layout, and decide whether order numbers should be
              baked into the final canvas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onCancel && (
              <button
                type="button"
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={onCancel}
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={onStartEditing}
              disabled={items.length === 0 || isComposing}
            >
              <Check className="h-4 w-4" />
              {isComposing ? 'Composing...' : 'Start editing'}
            </button>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {items.length} image{items.length === 1 ? '' : 's'} selected
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Drag by the handle or use the move buttons to reorder.
                </p>
              </div>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                Add images
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  if (event.target.files?.length) {
                    onAddFiles(event.target.files);
                  }
                  event.target.value = '';
                }}
              />
            </div>

            <div
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
              onDragOver={(event) => event.preventDefault()}
            >
              {items.map((item, index) => (
                <article
                  key={item.id}
                  className={`group relative overflow-hidden rounded-xl border bg-white transition dark:bg-slate-900 ${
                    dropIndex === index
                      ? 'border-indigo-400 ring-4 ring-indigo-100 dark:border-indigo-500/50 dark:ring-indigo-500/20'
                      : 'border-slate-200 dark:border-slate-800'
                  } ${dragIndex === index ? 'opacity-50' : 'opacity-100'}`}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragEnter={() => setDropIndex(index)}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  onDrop={() => handleDrop(index)}
                >
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800/60">
                    <img src={item.previewUrl} alt="" className="h-full w-full object-contain" />
                  </div>
                  {settings.numberingEnabled && (
                    <span className="absolute left-3 top-3 grid h-9 min-w-9 place-items-center rounded-full bg-indigo-600 px-2 text-sm font-bold text-white shadow-sm dark:bg-indigo-500">
                      {index + 1}
                    </span>
                  )}
                  <div className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
                    <button
                      type="button"
                      className="cursor-grab rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      aria-label={`Drag ${item.filename || `image ${index + 1}`} to reorder`}
                    >
                      <GripVertical className="h-4 w-4" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {item.filename || `Image ${index + 1}`}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatImageSize(item)}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-30 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      onClick={() => moveItem(item, index, -1)}
                      disabled={index === 0}
                      aria-label="Move image earlier"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-30 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      onClick={() => moveItem(item, index, 1)}
                      disabled={index === items.length - 1}
                      aria-label="Move image later"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-red-200 p-2 text-red-500 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label="Remove image"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {liveMessage}
            </p>
          </section>

          <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Layout
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {selectedLayout.label}
              </h2>
            </div>

            <div className="grid gap-2">
              {LAYOUT_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isActive = option.id === settings.layout;
                const isDisabled = option.id === 'before-after' && items.length !== 2;

                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`flex items-start gap-3 rounded-xl border p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 text-left transition ${
                      isActive
                        ? 'border-indigo-300 bg-indigo-50 text-slate-900 dark:border-indigo-500/50 dark:bg-indigo-500/15 dark:text-slate-100'
                        : 'border-slate-200 text-slate-900 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-100 dark:hover:bg-slate-800'
                    } disabled:cursor-not-allowed disabled:opacity-40`}
                    onClick={() => updateSettings({ layout: option.id })}
                    disabled={isDisabled}
                  >
                    <Icon className="mt-0.5 h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      <span className="block text-sm font-semibold">{option.label}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <label className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-sm font-semibold">Show order numbers</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Numbers update when you reorder.
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-indigo-600 dark:accent-indigo-500"
                  checked={settings.numberingEnabled}
                  onChange={(event) => updateSettings({ numberingEnabled: event.target.checked })}
                />
              </label>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default MultiImageArrangeStep;
