import { BackgroundMessageType } from '@/shared/messageTypes';
import { create } from 'zustand';
import type { UIState, PopupUIStore } from '@/types/settings';
import type { ToastVariant } from '@/types/common';
import { sendRuntimeMessageWithTimeout } from '@/shared/messaging';

const defaultUI: UIState = {
  activeTab: 'capture',
  showAdvanced: false,
  showMobileSimulator: false,
  isCapturing: false,
  toast: null,
  activeSubTab: 'frameworks',
  captureMode: 'single',
  breakpointSource: 'tailwind',
};

const useUIStore = create<PopupUIStore>()((set) => ({
  ui: defaultUI,

  setActiveTab: (tab) => {
    set((state) => ({ ui: { ...state.ui, activeTab: tab } }));
  },

  setActiveSubTab: (subTab) => {
    set((state) => ({ ui: { ...state.ui, activeSubTab: subTab } }));
  },

  setShowAdvanced: (show) => {
    set((state) => ({ ui: { ...state.ui, showAdvanced: show } }));
  },

  setShowMobileSimulator: (show) => {
    set((state) => ({ ui: { ...state.ui, showMobileSimulator: show } }));
  },

  setIsCapturing: (isCapturing) => {
    set((state) => ({ ui: { ...state.ui, isCapturing } }));
  },

  setCaptureMode: (mode) => {
    set((state) => ({ ui: { ...state.ui, captureMode: mode } }));
  },

  setBreakpointSource: (source) => {
    set((state) => ({ ui: { ...state.ui, breakpointSource: source } }));
  },

  showToast: (
    message: string,
    variant: ToastVariant = 'info',
    options: { duration?: number } = {}
  ) => {
    const toast = {
      id: Date.now(),
      message,
      variant,
      duration: options.duration ?? 2800,
    };
    set((state) => ({ ui: { ...state.ui, toast } }));
    return toast.id;
  },

  hideToast: (toastId?: number) => {
    set((state) => {
      if (!state.ui.toast) return state;
      if (toastId && state.ui.toast.id !== toastId) return state;
      return { ui: { ...state.ui, toast: null } };
    });
  },

  initializeCaptureState: async () => {
    try {
      const response = await sendRuntimeMessageWithTimeout<{ isCapturing?: boolean }>(
        { type: BackgroundMessageType.GetCapturingState },
        { timeoutMs: 5000, source: 'ui' }
      );
      if (response && typeof response.isCapturing === 'boolean') {
        const isCapturing = response.isCapturing;
        set((state) => ({ ui: { ...state.ui, isCapturing } }));
      }
    } catch (error) {
      console.warn('Could not verify capturing state with background:', error);
      set((state) => ({ ui: { ...state.ui, isCapturing: false } }));
    }
  },
}));

export default useUIStore;
