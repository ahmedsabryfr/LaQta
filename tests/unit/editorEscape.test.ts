import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', () => ({ useEffect: (effect: () => void) => effect() }));

type Listener = (event: KeyboardEvent) => void;
let listener: Listener | null = null;
vi.stubGlobal('window', {
  addEventListener: (_type: string, fn: Listener) => {
    listener = fn;
  },
  removeEventListener: () => {},
});

const { default: useKeyboardShortcuts } = await import('@/pages/editor/hooks/useKeyboardShortcuts');

const onEscape = vi.fn();
const noop = () => {};

const keydown = (defaultPrevented: boolean) => {
  const event = {
    key: 'Escape',
    target: { tagName: 'BUTTON', isContentEditable: false },
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented,
    preventDefault: vi.fn(),
  };
  listener?.(event as unknown as KeyboardEvent);
  return event;
};

describe('editor Escape shortcut', () => {
  beforeEach(() => {
    onEscape.mockClear();
    useKeyboardShortcuts({
      enabled: true,
      selectedId: null,
      shapesRef: { current: [] },
      onUndo: noop,
      onRedo: noop,
      onDeleteSelected: noop,
      onToggleShortcuts: noop,
      onSave: noop,
      onOpenSavingOptions: noop,
      canSave: true,
      canOpenSavingOptions: true,
      isExportInProgress: false,
      onSelectTool: noop,
      onEscape,
      commitShapes: noop,
      onNudgeSelected: noop,
      onDuplicateSelected: noop,
      onReorderSelected: noop,
    });
  });

  it('handles a plain Escape', () => {
    expect(keydown(false).preventDefault).toHaveBeenCalled();
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('leaves an Escape a dialog already took alone', () => {
    // The frame modal closes on Escape and marks the event; the saving options must stay open.
    keydown(true);
    expect(onEscape).not.toHaveBeenCalled();
  });
});
