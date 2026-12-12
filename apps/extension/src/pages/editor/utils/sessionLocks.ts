// Each editor tab holds a Web Lock on the session it has open, so other tabs can tell which
// recent edits are in use: they open those as a copy, and pruning or Clear all leaves them be.
// The browser releases a tab's locks when the tab closes or reloads.

const LOCK_PREFIX = 'laqta-editor-session:';

const getLockManager = (): LockManager | null =>
  typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null;

let held: { id: string; release: () => void } | null = null;
/** Bumped by every claim, so a slow earlier claim cannot replace a later one. */
let generation = 0;

/** Lets go of the session this tab holds, if any. */
export const releaseSessionClaim = () => {
  generation += 1;
  held?.release();
  held = null;
};

/**
 * Claims `id` for this tab, releasing any earlier claim. Waits up to `waitMs` for another holder
 * (a reloading tab lets go a moment late); false when another tab still has it open. Without
 * Web Locks every claim succeeds.
 */
export const claimSession = async (id: string, waitMs = 0): Promise<boolean> => {
  if (held?.id === id) return true;
  releaseSessionClaim();
  generation += 1;
  const claim = generation;
  const locks = getLockManager();
  if (!locks) return true;

  return new Promise<boolean>((resolve) => {
    let release: () => void = () => undefined;
    const holdUntilReleased = new Promise<void>((done) => {
      release = done;
    });
    const options: LockOptions =
      waitMs > 0 ? { signal: AbortSignal.timeout(waitMs) } : { ifAvailable: true };
    locks
      .request(`${LOCK_PREFIX}${id}`, options, (lock) => {
        if (!lock || claim !== generation) {
          resolve(false);
          return undefined;
        }
        if (held) held.release();
        held = { id, release };
        resolve(true);
        return holdUntilReleased;
      })
      .catch(() => resolve(false));
  });
};

/** Ids of the sessions open in any editor tab, this one included. */
export const getClaimedSessionIds = async (): Promise<string[]> => {
  const locks = getLockManager();
  if (!locks) return held ? [held.id] : [];
  try {
    const snapshot = await locks.query();
    return (snapshot.held ?? [])
      .map((lock) => lock.name ?? '')
      .filter((name) => name.startsWith(LOCK_PREFIX))
      .map((name) => name.slice(LOCK_PREFIX.length));
  } catch {
    return held ? [held.id] : [];
  }
};

/** The id this tab holds, if any. */
export const getHeldSessionId = () => held?.id ?? null;
