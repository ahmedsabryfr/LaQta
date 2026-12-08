import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react/offline';
import Header from './components/header';
import CaptureButtons from './components/capture-buttons';
import BreakpointPanel from './components/BreakpointPanel';
import SettingsView from './components/settings/SettingsView';
import { ModeToggle } from './components/common';
import Toast from './components/Toast';
import useSettingsStore from '../../store/settingsStore';
import useUIStore from '../../store/uiStore';
import { checkForMobileSimulator } from './lib/chromeUtils';
import { isEffectiveBreakpointMode } from './lib/modeUtils';
import { useCaptureActions } from './hooks/useCaptureActions';
import { useWhatsNew } from './hooks/useWhatsNew';
import WhatsNewCard from './components/WhatsNewCard';
import GlobalErrorBoundary from '../../ui/components/GlobalErrorBoundary';
import { useEngagementPrompt } from './hooks/useEngagementPrompt';
import { useInstallType } from '@/ui/hooks/useInstallType';
import { useResolvedTheme } from '@/ui/hooks/useResolvedTheme';
import { useUpdateCheck } from './hooks/useUpdateCheck';
import EngagementCard from './components/EngagementCard';
import StarOnGitHubCard from './components/StarOnGitHubCard';
import GithubUpdateCard from './components/GithubUpdateCard';
import { isFolderPickerSupported } from '@/ui/lib/installFolderStore';
import UpdateAvailableCard from './components/UpdateAvailableCard';

function AppContent() {
  const { settings, hydration, updateSetting, initializeSettings, initializeEngagementPrompt } =
    useSettingsStore();

  const { ui, setShowMobileSimulator, showToast, initializeCaptureState } = useUIStore();

  const [isLoading, setIsLoading] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const { cancelOperation } = useCaptureActions();
  const whatsNew = useWhatsNew();
  const installType = useInstallType();
  const updateCheck = useUpdateCheck({
    enabled: hydration.status === 'ready' && settings.checkForUpdates,
  });
  const engagementPrompt = useEngagementPrompt({
    installType,
    isSuppressed:
      isSettingsOpen ||
      !whatsNew.isLoaded ||
      whatsNew.shouldShow ||
      updateCheck.update !== null ||
      updateCheck.banner !== null,
  });

  const handleCancelOperation = async () => {
    setIsLoading(true);
    await cancelOperation();
    setIsLoading(false);
  };

  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Verify capturing state with background script (handles stale state from closed popup)
        await initializeCaptureState();
        await initializeSettings();
        initializeEngagementPrompt();

        // Check for mobile simulator
        const hasMobileSimulator = await checkForMobileSimulator();
        setShowMobileSimulator(hasMobileSimulator ?? false);

        // Show resize info toast on first popup open
        if (!useSettingsStore.getState().settings.hasSeenResizeInfo) {
          showToast('Page may resize for capturing best quality', 'info', {
            duration: 4000,
          });
          updateSetting('hasSeenResizeInfo', true);
        }
      } catch (error) {
        console.warn('Failed to initialize app', error);
      }
    };

    initializeApp();
  }, [
    initializeCaptureState,
    initializeSettings,
    initializeEngagementPrompt,
    setShowMobileSimulator,
    showToast,
    updateSetting,
  ]);

  // Global Esc key listener for cancellation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ui.isCapturing) {
        e.preventDefault();
        cancelOperation();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ui.isCapturing, cancelOperation]);

  const isBreakpointMode = isEffectiveBreakpointMode(settings, ui);
  const resolvedTheme = useResolvedTheme(settings.theme);

  return (
    <div className={resolvedTheme === 'dark' ? 'dark' : ''}>
      <Toast />
      <div
        className={`min-w-[500px] max-w-[600px] bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-50 relative shadow-lg ${
          isSettingsOpen ? '' : 'p-6'
        }`}
      >
        {isSettingsOpen ? (
          <SettingsView onBack={() => setIsSettingsOpen(false)} />
        ) : (
          <div className="flex h-full flex-col animate-in fade-in slide-in-from-left-4 duration-200">
            {/* Header */}
            <Header onOpenSettings={() => setIsSettingsOpen(true)} />

            {/* What's New card (shown after version updates) */}
            {whatsNew.shouldShow && whatsNew.entry && (
              <WhatsNewCard
                entry={whatsNew.entry}
                onDismiss={whatsNew.dismiss}
                onViewReleaseNotes={whatsNew.openReleaseNotes}
              />
            )}

            {process.env.LAQTA_CHANNEL === 'github'
              ? updateCheck.banner && (
                  <GithubUpdateCard
                    banner={updateCheck.banner}
                    currentVersion={chrome.runtime.getManifest().version}
                    downloadStarted={updateCheck.downloadStarted}
                    canUpdateInPlace={isFolderPickerSupported()}
                    onUpdateNow={updateCheck.openUpdater}
                    onDownload={updateCheck.openDownload}
                    onWhatsNew={updateCheck.openReleaseNotes}
                    onRestart={updateCheck.restart}
                    onDismiss={updateCheck.dismiss}
                  />
                )
              : updateCheck.update && (
                  <UpdateAvailableCard
                    currentVersion={chrome.runtime.getManifest().version}
                    version={updateCheck.update.version}
                    onDownload={updateCheck.openDownload}
                    onWhatsNew={updateCheck.openReleaseNotes}
                    onDismiss={updateCheck.dismiss}
                  />
                )}

            {engagementPrompt.prompt === 'combined' && (
              <EngagementCard
                onRate={engagementPrompt.onRate}
                onStar={engagementPrompt.onStar}
                onNotNow={engagementPrompt.onNotNow}
              />
            )}
            {(engagementPrompt.prompt === 'star-local' ||
              engagementPrompt.prompt === 'star-only') && (
              <StarOnGitHubCard
                variant={engagementPrompt.prompt === 'star-local' ? 'local' : 'rated'}
                onStar={engagementPrompt.onStar}
                onNotNow={engagementPrompt.onNotNow}
              />
            )}

            {/* Mode Toggle above capture buttons on the right (only if enabled in settings) */}
            {settings.enableBreakpointMode && (
              <div className="mb-2 flex justify-end">
                <ModeToggle />
              </div>
            )}

            {/* Main Capture Section */}
            <CaptureButtons isBatchMode={isBreakpointMode} />

            {/* Breakpoint Setup (only in breakpoint mode) */}
            {isBreakpointMode && (
              <div className="mt-4">
                <BreakpointPanel />
              </div>
            )}
          </div>
        )}

        {/* Status while capturing */}
        {ui.isCapturing && (
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-indigo-500 dark:text-indigo-400">
            <Icon icon="line-md:loading-loop" width="20" height="20" />
            <span>Capturing...</span>
          </div>
        )}

        {/* Cancel Button */}
        {ui.isCapturing && (
          <div className="fixed bottom-4 right-4 z-50 animate-pulse">
            <button
              onClick={handleCancelOperation}
              className="flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white rounded-lg shadow-xl transition-all duration-200 font-semibold hover:shadow-2xl active:scale-95"
              title="Cancel operation (Esc)"
              disabled={isLoading}
            >
              <span className="text-lg">
                {isLoading ? <Icon icon="line-md:loading-loop" width="32" height="32" /> : '✕'}
              </span>
              <span>{isLoading ? 'Cancelling...' : 'Cancel'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <GlobalErrorBoundary>
      <AppContent />
    </GlobalErrorBoundary>
  );
}
