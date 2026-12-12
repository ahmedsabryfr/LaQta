// Open state for the shortcuts modal, and whether any modal blocks editor shortcuts.
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

export interface UseEditorModalsReturn {
  showShortcuts: boolean;
  setShowShortcuts: Dispatch<SetStateAction<boolean>>;
  anyModalOpen: boolean;
}

const useEditorModals = (): UseEditorModalsReturn => {
  const [showShortcuts, setShowShortcuts] = useState(false);
  return { showShortcuts, setShowShortcuts, anyModalOpen: showShortcuts };
};

export default useEditorModals;
