import { describe, expect, it } from 'vitest';
import { selectPrompt, type PromptContext } from '@/pages/popup/lib/promptCoordinator';
import {
  ENGAGEMENT_PROMPT_MAX_DISMISSALS,
  REVIEW_PROMPT_COOLDOWN_MS,
  REVIEW_PROMPT_INSTALL_AGE_MS,
  REVIEW_PROMPT_MIN_SCREENSHOTS,
} from '@/pages/popup/lib/review';

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

const make = (
  over: {
    dev?: boolean;
    state?: Partial<PromptContext['settings']['engagementPrompt']>;
    screenshotCount?: number;
    ctx?: Partial<PromptContext>;
  } = {}
): PromptContext => ({
  settings: {
    screenshotCount: over.screenshotCount ?? REVIEW_PROMPT_MIN_SCREENSHOTS,
    engagementPrompt: {
      installedAt: NOW - REVIEW_PROMPT_INSTALL_AGE_MS - DAY,
      lastPromptedAt: null,
      dismissCount: 0,
      hasRated: false,
      hasStarred: false,
      completed: false,
      ...over.state,
    },
  },
  isDevInstall: over.dev ?? false,
  installTypeKnown: true,
  now: NOW,
  isCapturing: false,
  isSuppressed: false,
  dismissedForSession: false,
  ...over.ctx,
});

describe('selectPrompt: gates', () => {
  it('shows nothing until the install type is known', () => {
    expect(selectPrompt(make({ ctx: { installTypeKnown: false } }))).toBeNull();
  });

  it('shows nothing below the capture threshold', () => {
    expect(selectPrompt(make({ screenshotCount: REVIEW_PROMPT_MIN_SCREENSHOTS - 1 }))).toBeNull();
    expect(selectPrompt(make({ screenshotCount: REVIEW_PROMPT_MIN_SCREENSHOTS }))).toBe('combined');
  });

  it('shows nothing before the install-age gate or when installedAt is unknown', () => {
    expect(
      selectPrompt(make({ state: { installedAt: NOW - REVIEW_PROMPT_INSTALL_AGE_MS + 1 } }))
    ).toBeNull();
    expect(selectPrompt(make({ state: { installedAt: null } }))).toBeNull();
    expect(selectPrompt(make({ state: { installedAt: NOW - REVIEW_PROMPT_INSTALL_AGE_MS } }))).toBe(
      'combined'
    );
  });

  it.each([
    ['capturing', { isCapturing: true }],
    ['suppressed (settings, What is New, update banner)', { isSuppressed: true }],
    ['dismissed for the session', { dismissedForSession: true }],
  ])('shows nothing while %s', (_label, ctx) => {
    expect(selectPrompt(make({ ctx }))).toBeNull();
    expect(selectPrompt(make({ dev: true, ctx }))).toBeNull();
    expect(selectPrompt(make({ state: { hasRated: true }, ctx }))).toBeNull();
  });
});

describe('selectPrompt: store installs', () => {
  it('gives a new user the combined card', () => {
    expect(selectPrompt(make())).toBe('combined');
  });

  it('gives a user who only rated under the old flow the star-only card', () => {
    expect(selectPrompt(make({ state: { hasRated: true, lastPromptedAt: NOW - 30 * DAY } }))).toBe(
      'star-only'
    );
  });

  it('never returns after Rate or Star was pressed on the combined card', () => {
    expect(
      selectPrompt(
        make({ state: { hasRated: true, completed: true, lastPromptedAt: NOW - 90 * DAY } })
      )
    ).toBeNull();
    expect(
      selectPrompt(
        make({ state: { hasStarred: true, completed: true, lastPromptedAt: NOW - 90 * DAY } })
      )
    ).toBeNull();
  });

  it('stops for good once starred, even without the completed flag', () => {
    expect(
      selectPrompt(make({ state: { hasRated: true, hasStarred: true, lastPromptedAt: null } }))
    ).toBeNull();
    expect(selectPrompt(make({ state: { hasStarred: true } }))).toBeNull();
  });
});

describe('selectPrompt: development installs', () => {
  it('gives the star-only card, never the combined one', () => {
    expect(selectPrompt(make({ dev: true }))).toBe('star-local');
    expect(selectPrompt(make({ dev: true, state: { hasRated: true } }))).toBe('star-local');
  });

  it('stops once starred', () => {
    expect(selectPrompt(make({ dev: true, state: { hasStarred: true } }))).toBeNull();
    expect(selectPrompt(make({ dev: true, state: { completed: true } }))).toBeNull();
  });
});

describe('selectPrompt: cooldown and dismissal limit', () => {
  it.each([
    ['store', false],
    ['local', true],
  ])('waits out the 7 day cooldown after "Not now" on a %s install', (_label, dev) => {
    const dismissed = (lastPromptedAt: number) =>
      selectPrompt(make({ dev, state: { dismissCount: 1, lastPromptedAt } }));
    expect(dismissed(NOW - REVIEW_PROMPT_COOLDOWN_MS + 1)).toBeNull();
    expect(dismissed(NOW - REVIEW_PROMPT_COOLDOWN_MS)).toBe(dev ? 'star-local' : 'combined');
  });

  it('applies the cooldown to the star-only card too', () => {
    const state = { hasRated: true, dismissCount: 1 };
    expect(selectPrompt(make({ state: { ...state, lastPromptedAt: NOW - DAY } }))).toBeNull();
    expect(
      selectPrompt(make({ state: { ...state, lastPromptedAt: NOW - REVIEW_PROMPT_COOLDOWN_MS } }))
    ).toBe('star-only');
  });

  it('allows a prompt after one and two dismissals but never after the third', () => {
    const afterWeek = NOW - REVIEW_PROMPT_COOLDOWN_MS;
    for (const dismissCount of [1, 2]) {
      expect(selectPrompt(make({ state: { dismissCount, lastPromptedAt: afterWeek } }))).toBe(
        'combined'
      );
    }
    for (const dev of [false, true]) {
      for (const dismissCount of [ENGAGEMENT_PROMPT_MAX_DISMISSALS, 7]) {
        expect(
          selectPrompt(make({ dev, state: { dismissCount, lastPromptedAt: NOW - 365 * DAY } }))
        ).toBeNull();
      }
    }
    expect(
      selectPrompt(
        make({ state: { hasRated: true, dismissCount: 3, lastPromptedAt: NOW - 365 * DAY } })
      )
    ).toBeNull();
  });

  it('returns at most one known prompt for any combination of state', () => {
    for (const hasRated of [false, true]) {
      for (const hasStarred of [false, true]) {
        for (const completed of [false, true]) {
          for (const dismissCount of [0, 2, 3]) {
            for (const lastPromptedAt of [null, NOW - 30 * DAY, NOW - DAY]) {
              for (const dev of [false, true]) {
                const result = selectPrompt(
                  make({
                    dev,
                    state: { hasRated, hasStarred, completed, dismissCount, lastPromptedAt },
                  })
                );
                expect([null, 'combined', 'star-local', 'star-only']).toContain(result);
                if (dev) expect(result).not.toBe('combined');
              }
            }
          }
        }
      }
    }
  });
});
