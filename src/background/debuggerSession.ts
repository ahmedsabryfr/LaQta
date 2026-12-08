// Owns the debugger attach/cleanup lifecycle shared by every debugger-based capture flow.

import type { ChromeDebuggerTarget } from '@/types/background';
import {
  attachDebugger,
  detachDebugger,
  ensurePageDomain,
  readScrollPosition,
  resetDeviceMetrics,
  restoreScrollPosition,
} from './device';
import type { ScrollPosition } from './device';

export interface DebuggerSessionOptions {
  /** Save the page scroll on entry and restore it on exit. Default true. */
  restoreScroll?: boolean;
  /** Clear device metrics and un-hide scrollbars on exit. Default true. */
  resetEmulation?: boolean;
  /** Enable the Page domain after attaching. Default true. */
  enablePageDomain?: boolean;
}

export interface DebuggerSession {
  target: ChromeDebuggerTarget;
  originalScroll: ScrollPosition | null;
}

/**
 * Attach to the tab, run `run`, then always clean up in a fixed order:
 * reset emulation, restore scroll (after the reset, since a tall emulated viewport clamps
 * scrolling), detach. Cleanup steps swallow their own errors so later steps still run.
 */
export const withDebuggerSession = async <T>(
  tabId: number,
  options: DebuggerSessionOptions,
  run: (session: DebuggerSession) => Promise<T>
): Promise<T> => {
  const { restoreScroll = true, resetEmulation = true, enablePageDomain = true } = options;
  const target = await attachDebugger(tabId);
  const session: DebuggerSession = { target, originalScroll: null };
  try {
    if (enablePageDomain) await ensurePageDomain(target);
    if (restoreScroll) session.originalScroll = await readScrollPosition(target);
    return await run(session);
  } finally {
    if (resetEmulation) await resetDeviceMetrics(target);
    if (restoreScroll) await restoreScrollPosition(target, session.originalScroll);
    await detachDebugger(target);
  }
};
