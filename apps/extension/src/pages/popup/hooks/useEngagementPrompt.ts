import { useState } from 'react';
import useSettingsStore from '@/store/settingsStore';
import useUIStore from '@/store/uiStore';
import { GITHUB_REPO_URL, REVIEW_URL } from '@/shared/links';
import { selectPrompt, type EngagementPrompt } from '@/pages/popup/lib/promptCoordinator';
import type { InstallType } from '@/ui/hooks/useInstallType';

interface UseEngagementPromptOptions {
  installType: InstallType;
  isSuppressed?: boolean;
}

/** Single owner of the rate/star prompt: at most one card is ever returned. */
export function useEngagementPrompt({
  installType,
  isSuppressed = false,
}: UseEngagementPromptOptions) {
  const { settings, markEngagementDismissed, markRated, markStarred } = useSettingsStore();
  const { ui, showToast } = useUIStore();
  const [dismissedForSession, setDismissedForSession] = useState(false);

  const prompt: EngagementPrompt | null = selectPrompt({
    settings,
    isDevInstall: installType === 'development',
    installTypeKnown: installType !== null,
    now: Date.now(),
    isCapturing: ui.isCapturing,
    isSuppressed,
    dismissedForSession,
  });

  const onNotNow = () => {
    markEngagementDismissed();
    setDismissedForSession(true);
  };

  const onRate = async () => {
    try {
      await chrome.tabs.create({ url: REVIEW_URL });
      markRated();
      setDismissedForSession(true);
    } catch (error) {
      console.error('Failed to open review page:', error);
      showToast('Could not open the review page.', 'error');
    }
  };

  const onStar = async () => {
    try {
      await chrome.tabs.create({ url: GITHUB_REPO_URL });
      markStarred();
      setDismissedForSession(true);
    } catch (error) {
      console.error('Failed to open GitHub:', error);
      showToast('Could not open GitHub.', 'error');
    }
  };

  return { prompt, onNotNow, onRate, onStar };
}
