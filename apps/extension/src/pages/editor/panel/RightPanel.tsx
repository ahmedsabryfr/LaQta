// The editor's right-side panel: a tab strip (Layers, Export) and the selected tab's content.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

export type RightPanelTab = 'layers' | 'export';

export interface RightPanelTabDefinition {
  id: RightPanelTab;
  label: string;
  content: ReactNode;
}

interface RightPanelProps {
  tabs: ReadonlyArray<RightPanelTabDefinition>;
  activeTab: RightPanelTab;
  onSelectTab: (tab: RightPanelTab) => void;
  onClose: () => void;
}

const RightPanel = ({ tabs, activeTab, onSelectTab, onClose }: RightPanelProps) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + tabs.length) % tabs.length;
    onSelectTab(tabs[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <aside
      aria-label="Panel"
      data-testid="editor-right-panel"
      className="flex w-[304px] shrink-0 flex-col border-l border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-slate-200 pr-2 pl-3 dark:border-slate-800">
        <div role="tablist" aria-label="Panel tabs" className="flex items-center gap-1">
          {tabs.map((tab, index) => {
            const selected = tab.id === active.id;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                id={`right-panel-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`right-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={`rounded-md px-2.5 py-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  selected
                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          title="Close panel"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div
        id={`right-panel-${active.id}`}
        role="tabpanel"
        aria-labelledby={`right-panel-tab-${active.id}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {active.content}
      </div>
    </aside>
  );
};

export default RightPanel;
