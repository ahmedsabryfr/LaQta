// Decides which (if any) engagement prompt the popup may show. One pure function, so the
// cards can never appear together.
//
//   combined    Store installs: one card offering "Rate" or "Star".
//   star-local  Local (development) installs cannot rate, so they get a star-only card.
//   star-only   A store user who rated under the old two-card flow but never starred.
//
// Acting on a card ends the prompts. "Not now" starts a cooldown, and after
// ENGAGEMENT_PROMPT_MAX_DISMISSALS of them the prompt never returns.

import type { Settings } from '@/types/settings';
import {
  ENGAGEMENT_PROMPT_MAX_DISMISSALS,
  REVIEW_PROMPT_COOLDOWN_MS,
  REVIEW_PROMPT_INSTALL_AGE_MS,
  REVIEW_PROMPT_MIN_SCREENSHOTS,
} from './review';

export type EngagementPrompt = 'combined' | 'star-local' | 'star-only';

export interface PromptContext {
  settings: Pick<Settings, 'engagementPrompt' | 'screenshotCount'>;
  /** `chrome.management.getSelf().installType === 'development'`. */
  isDevInstall: boolean;
  /** False until the install type is known, so a card never flashes for the wrong audience. */
  installTypeKnown: boolean;
  now: number;
  isCapturing: boolean;
  isSuppressed: boolean;
  dismissedForSession: boolean;
}

export function selectPrompt(context: PromptContext): EngagementPrompt | null {
  const { settings, isDevInstall, installTypeKnown, now, isCapturing } = context;
  const { engagementPrompt: state, screenshotCount } = settings;

  if (!installTypeKnown || context.isSuppressed || context.dismissedForSession || isCapturing) {
    return null;
  }
  if (screenshotCount < REVIEW_PROMPT_MIN_SCREENSHOTS) return null;
  if (state.installedAt === null || now - state.installedAt < REVIEW_PROMPT_INSTALL_AGE_MS) {
    return null;
  }

  if (state.completed || state.hasStarred) return null;
  if (state.dismissCount >= ENGAGEMENT_PROMPT_MAX_DISMISSALS) return null;
  if (state.lastPromptedAt !== null && now - state.lastPromptedAt < REVIEW_PROMPT_COOLDOWN_MS) {
    return null;
  }

  if (isDevInstall) return 'star-local';
  return state.hasRated ? 'star-only' : 'combined';
}
