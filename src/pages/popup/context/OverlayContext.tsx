import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

type OverlayContextValue = {
  isActive: boolean;
  showOverlay: (key?: string) => void;
  hideOverlay: (key?: string) => void;
  hideAll: () => void;
};

type OverlayProviderProps = {
  children: ReactNode;
};

const OverlayContext = createContext<OverlayContextValue | null>(null);

export const OverlayProvider = ({ children }: OverlayProviderProps) => {
  const [keys, setKeys] = useState<Set<string>>(() => new Set());

  const showOverlay = useCallback((key?: string) => {
    setKeys((prev) => {
      const next = new Set(prev);
      next.add(key || '__default__');
      return next;
    });
  }, []);

  const hideOverlay = useCallback((key?: string) => {
    setKeys((prev) => {
      const next = new Set(prev);
      next.delete(key || '__default__');
      return next;
    });
  }, []);

  const hideAll = useCallback(() => setKeys(new Set()), []);

  const isActive = keys.size > 0;

  useEffect(() => {
    if (!isActive) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hideAll();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, hideAll]);

  const value = useMemo(
    () => ({ isActive, showOverlay, hideOverlay, hideAll }),
    [isActive, showOverlay, hideOverlay, hideAll]
  );

  return (
    <OverlayContext.Provider value={value}>
      {children}
      {isActive &&
        createPortal(
          <div
            onClick={hideAll}
            role="presentation"
            className="fixed inset-0 z-20 bg-slate-900/40 backdrop-blur-[5px] duration-500"
          />,
          document.body
        )}
    </OverlayContext.Provider>
  );
};

export const useOverlay = (): OverlayContextValue => {
  const ctx = useContext(OverlayContext);
  if (!ctx) throw new Error('useOverlay must be used within OverlayProvider');
  return ctx;
};
