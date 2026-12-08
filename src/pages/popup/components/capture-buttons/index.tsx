import { useState } from 'react';
import type { MouseEvent } from 'react';
import { Icon } from '@iconify/react/offline';
import CaptureCard from './CaptureButton';
import CaptureActionModal from '../CaptureActionModal';
import FullPageWarningModal from '../FullPageWarningModal';
import useSettingsStore from '@/store/settingsStore';
import useUIStore from '@/store/uiStore';
import { useCaptureActions } from '@/pages/popup/hooks/useCaptureActions';
import { isEffectiveBreakpointMode } from '@/pages/popup/lib/modeUtils';
import type { OutputAction } from '@/types/common';
import type { FullPageCaptureWarning } from '@/types/capture';

interface CaptureButtonsProps {
  isBatchMode?: boolean;
}

interface PendingFullPageWarning {
  warning: FullPageCaptureWarning;
  captureType: 'single' | 'breakpoint';
  outputAction: OutputAction;
}

const CaptureButtons = ({ isBatchMode: externalBatchMode }: CaptureButtonsProps) => {
  const { settings, updateSetting } = useSettingsStore();
  const { ui, showToast } = useUIStore();
  const {
    handleViewportCapture,
    handleElementCapture,
    handleRegionCapture,
    handleMobileSimulatorCapture,
    handleWhateverCapture,
    handleOpenEditor,
    handleCapture,
    handleFullPageAllCapture,
  } = useCaptureActions();
  const [pendingCapture, setPendingCapture] = useState<null | 'viewport' | 'fullpage'>(null);
  const [pendingFullPageWarning, setPendingFullPageWarning] =
    useState<PendingFullPageWarning | null>(null);

  const internalBreakpointMode = isEffectiveBreakpointMode(settings, ui);
  const isBreakpointMode = externalBatchMode ?? internalBreakpointMode;
  const hasBreakpoints = settings.breakpoints.length > 0;

  const runSingleAction = async (captureType: 'viewport' | 'fullpage', action: OutputAction) => {
    if (captureType === 'viewport') {
      await handleViewportCapture(action);
      return;
    }

    const warning = await handleWhateverCapture(action);
    if (warning) {
      setPendingFullPageWarning({ warning, captureType: 'single', outputAction: action });
    }
  };

  const handleViewportClick = async (event: MouseEvent<HTMLButtonElement>) => {
    if (isBreakpointMode) {
      await handleCapture();
      return;
    }

    if (event.shiftKey) {
      setPendingCapture('viewport');
      return;
    }

    if (settings.singleCaptureDefaultAction) {
      await runSingleAction('viewport', settings.singleCaptureDefaultAction);
      return;
    }

    setPendingCapture('viewport');
  };

  const handleFullPageClick = async (event: MouseEvent<HTMLButtonElement>) => {
    if (isBreakpointMode) {
      const warning = await handleFullPageAllCapture();
      if (warning) {
        setPendingFullPageWarning({ warning, captureType: 'breakpoint', outputAction: 'download' });
      }
      return;
    }

    if (event.shiftKey) {
      setPendingCapture('fullpage');
      return;
    }

    if (settings.singleCaptureDefaultAction) {
      await runSingleAction('fullpage', settings.singleCaptureDefaultAction);
      return;
    }

    setPendingCapture('fullpage');
  };

  const handleModalAction = async (action: OutputAction, rememberAsDefault: boolean) => {
    if (!pendingCapture) return;
    const captureType = pendingCapture;
    setPendingCapture(null);
    if (rememberAsDefault) {
      updateSetting('singleCaptureDefaultAction', action);
      const actionLabel = action.charAt(0).toUpperCase() + action.slice(1);
      showToast(
        `${actionLabel} saved as your default. You can change this in Settings > Capture anytime.`,
        'info',
        {
          duration: 3200,
        }
      );
    }
    await runSingleAction(captureType, action);
  };

  const handleProceedWithWarning = async () => {
    if (!pendingFullPageWarning) return;
    const context = pendingFullPageWarning;
    setPendingFullPageWarning(null);

    if (context.captureType === 'single') {
      await handleWhateverCapture(context.outputAction, true);
      return;
    }

    await handleFullPageAllCapture(true);
  };

  const handleUseStandardFromWarning = async () => {
    if (!pendingFullPageWarning) return;
    const context = pendingFullPageWarning;
    setPendingFullPageWarning(null);

    if (context.captureType === 'single') {
      await handleWhateverCapture(context.outputAction, false, true);
      return;
    }

    await handleFullPageAllCapture(false, true);
  };

  return (
    <div className="space-y-4">
      {pendingCapture && !isBreakpointMode && (
        <CaptureActionModal
          captureType={pendingCapture}
          defaultAction={settings.singleCaptureDefaultAction}
          isBusy={ui.isCapturing}
          onAction={handleModalAction}
          onCancel={() => setPendingCapture(null)}
        />
      )}

      {pendingFullPageWarning && (
        <FullPageWarningModal
          warning={pendingFullPageWarning.warning}
          isBusy={ui.isCapturing}
          onProceed={() => {
            void handleProceedWithWarning();
          }}
          onUseStandard={() => {
            void handleUseStandardFromWarning();
          }}
          onCancel={() => setPendingFullPageWarning(null)}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        {ui.showMobileSimulator ? (
          <CaptureCard
            onClick={() => {
              void handleMobileSimulatorCapture();
            }}
            isDisabled={ui.isCapturing}
            icon={<Icon icon="line-md:compass-loop" width="28" height="28" />}
            title="Mobile"
            subtitle="device preview"
            className={isBreakpointMode ? 'capture-card-batch-mode' : ''}
          />
        ) : (
          <>
            <CaptureCard
              onClick={handleViewportClick}
              isDisabled={ui.isCapturing || (isBreakpointMode && !hasBreakpoints)}
              icon={<Icon icon="line-md:monitor-screenshot" width="28" height="28" />}
              title="Viewport"
              subtitle={isBreakpointMode ? 'all breakpoints' : 'visible area'}
              className={isBreakpointMode ? 'capture-card-batch-mode' : ''}
            />
            <CaptureCard
              onClick={handleFullPageClick}
              isDisabled={ui.isCapturing || (isBreakpointMode && !hasBreakpoints)}
              icon={<Icon icon="line-md:document-list" width="28" height="28" />}
              title="Full Page"
              subtitle={isBreakpointMode ? 'all breakpoints' : 'scroll capture'}
              className={isBreakpointMode ? 'capture-card-batch-mode' : ''}
            />
            <CaptureCard
              onClick={() => {
                void handleElementCapture();
              }}
              isDisabled={ui.isCapturing}
              icon={<Icon icon="line-md:hazard-lights" width="28" height="28" />}
              title="Element"
              subtitle="pick & capture"
              className={isBreakpointMode ? 'capture-card-batch-mode' : ''}
            />

            <CaptureCard
              onClick={() => {
                void handleRegionCapture();
              }}
              isDisabled={ui.isCapturing || isBreakpointMode}
              icon={<Icon icon="line-md:my-location-loop" width="28" height="28" />}
              title="Region"
              subtitle={isBreakpointMode ? 'not available' : 'draw to crop'}
              className={isBreakpointMode ? 'capture-card-batch-mode' : ''}
            />
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          void handleOpenEditor();
        }}
        disabled={ui.isCapturing}
        className="flex w-full items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/60"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400">
            <Icon icon="line-md:image-filled" width="22" height="22" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Open Editor
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400">Edit your own image</span>
          </div>
        </div>
        <Icon
          icon="line-md:arrow-right"
          width="20"
          height="20"
          className="text-indigo-500 dark:text-indigo-400"
        />
      </button>

      {!isBreakpointMode && settings.singleCaptureDefaultAction && (
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Shift-click Viewport or Full Page to choose an action once.
        </p>
      )}

      {isBreakpointMode && !hasBreakpoints && (
        <p className="text-xs text-amber-500 dark:text-amber-400 text-center">
          Select breakpoints below to enable batch capture
        </p>
      )}
    </div>
  );
};

export default CaptureButtons;
