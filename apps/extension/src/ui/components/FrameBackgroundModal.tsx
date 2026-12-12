import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Icon } from '@iconify/react/offline';
import useModalA11y from '@/ui/hooks/useModalA11y';
import type {
  FrameBackgroundChoice,
  FrameCustomBackground,
  FrameTheme,
  FrameWindowStyle,
} from '@/types/settings';
import FramePreviewCanvas from './frame-modal/FramePreviewCanvas';
import {
  BackgroundPicker,
  FRAME_FOCUS_RING as FOCUS_RING,
  PaddingPicker,
  SectionLabel,
  WindowStylePicker,
  WindowThemePicker,
} from './frame-modal/FrameStyleControls';
import { describeFrameDraft, type FrameDraft } from './frame-modal/frameDraft';
import { nextRovingIndex } from './frame-modal/keyboard';

export type FrameModalTab = 'background' | 'window' | 'padding';

const TABS: ReadonlyArray<{ id: FrameModalTab; label: string; icon: string }> = [
  { id: 'background', label: 'Background', icon: 'mdi:palette-outline' },
  { id: 'window', label: 'Window', icon: 'mdi:application-outline' },
  { id: 'padding', label: 'Padding', icon: 'mdi:arrow-expand-all' },
];

interface FrameBackgroundModalProps {
  open: boolean;
  backgroundPreset: FrameBackgroundChoice;
  customBackground: FrameCustomBackground;
  paddingEnabled: boolean;
  padding: number;
  windowStyle: FrameWindowStyle;
  theme: FrameTheme;
  onClose: () => void;
  onSave: (next: FrameDraft) => void;
  layerClassName?: string;
}

/**
 * Frame style editor, preview first: the export drawn by the real renderer stays on top while
 * the Background, Window and Padding tabs below change it. Nothing is saved until Save.
 */
const FrameBackgroundModal = ({
  open,
  backgroundPreset,
  customBackground,
  paddingEnabled,
  padding,
  windowStyle,
  theme,
  onClose,
  onSave,
  layerClassName = 'z-50',
}: FrameBackgroundModalProps) => {
  const [draft, setDraft] = useState<FrameDraft>({
    backgroundPreset,
    customBackground,
    paddingEnabled,
    padding,
    windowStyle,
    theme,
  });
  const [tab, setTab] = useState<FrameModalTab>('background');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft({ backgroundPreset, customBackground, paddingEnabled, padding, windowStyle, theme });
    setTab('background');
  }, [backgroundPreset, customBackground, open, padding, paddingEnabled, theme, windowStyle]);

  useModalA11y({ open, onClose, dialogRef });

  if (!open) return null;

  const update = (changes: Partial<FrameDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  const summary = describeFrameDraft(draft);
  const selectTab = (next: FrameModalTab) => {
    setTab(next);
    panelScrollRef.current?.scrollTo({ top: 0 });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = nextRovingIndex(event.key, index, TABS.length, { orientation: 'horizontal' });
    if (next === null) return;
    event.preventDefault();
    selectTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  const panelProps = (id: FrameModalTab) => ({
    id: `frame-panel-${id}`,
    role: 'tabpanel',
    'aria-labelledby': `frame-tab-${id}`,
    hidden: tab !== id,
  });

  return (
    <div className={`fixed inset-0 flex items-center justify-center p-3 sm:p-4 ${layerClassName}`}>
      <div className="absolute inset-0 bg-slate-950/50" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="frame-background-title"
        aria-describedby="frame-background-summary"
        tabIndex={-1}
        className="relative flex max-h-[calc(100vh-1.5rem)] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-2">
          <h3
            id="frame-background-title"
            className="text-base font-semibold text-slate-900 dark:text-slate-50"
          >
            Frame style
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close without saving"
            className={`-mr-1.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${FOCUS_RING}`}
          >
            <Icon icon="mdi:close" width="18" height="18" aria-hidden="true" />
          </button>
        </div>

        {/* Live preview, drawn by the export renderer */}
        <div className="shrink-0 px-4">
          <div className="flex h-[clamp(160px,30vh,300px)] items-center justify-center rounded-xl bg-slate-100 p-2 ring-1 ring-slate-200 dark:bg-slate-950/60 dark:ring-slate-700">
            <FramePreviewCanvas
              draft={draft}
              label={`Preview: ${summary}`}
              className="max-h-full max-w-full rounded-md shadow-sm"
            />
          </div>
          <p
            id="frame-background-summary"
            className="mt-1.5 truncate text-center text-xs text-slate-600 dark:text-slate-300"
          >
            {summary}
          </p>
        </div>

        {/* Tabs */}
        <div className="shrink-0 px-4 pt-3">
          <div
            role="tablist"
            aria-label="Frame settings"
            className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          >
            {TABS.map((item, index) => {
              const selected = item.id === tab;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  id={`frame-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`frame-panel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(item.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold transition-colors ${FOCUS_RING} ${
                    selected
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Icon icon={item.icon} width="16" height="16" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Panel */}
        <div ref={panelScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
          <div {...panelProps('background')}>
            <BackgroundPicker draft={draft} onChange={update} />
          </div>

          <div {...panelProps('window')}>
            <div className="space-y-4">
              <div>
                <SectionLabel id="frame-window-style-label">Style</SectionLabel>
                <WindowStylePicker
                  draft={draft}
                  onChange={update}
                  labelledBy="frame-window-style-label"
                />
              </div>
              <div>
                <SectionLabel id="frame-window-theme-label">Window colour</SectionLabel>
                <WindowThemePicker
                  draft={draft}
                  onChange={update}
                  labelledBy="frame-window-theme-label"
                />
              </div>
            </div>
          </div>

          <div {...panelProps('padding')}>
            <SectionLabel id="frame-padding-label">Padding around the window</SectionLabel>
            <PaddingPicker
              draft={draft}
              onChange={update}
              labelledBy="frame-padding-label"
              sliderId="frame-background-padding"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <button type="button" onClick={onClose} className={`btn btn-outline ${FOCUS_RING}`}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className={`btn btn-primary ${FOCUS_RING}`}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default FrameBackgroundModal;
