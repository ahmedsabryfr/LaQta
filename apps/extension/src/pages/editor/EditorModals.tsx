// The editor's modal dialogs: the keyboard shortcuts reference. Export options live in the
// right panel's Export tab.
import ShortcutsModal from './ShortcutsModal';
import type { UseEditorModalsReturn } from './hooks/useEditorModals';

interface EditorModalsProps {
  modals: UseEditorModalsReturn;
}

const EditorModals = ({ modals }: EditorModalsProps) => {
  const { showShortcuts, setShowShortcuts } = modals;

  return <ShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />;
};

export default EditorModals;
