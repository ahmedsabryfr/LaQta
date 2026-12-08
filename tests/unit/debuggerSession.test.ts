import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const scroll = { x: 3, y: 0 };

vi.mock('@/background/device', () => ({
  attachDebugger: vi.fn(async (tabId: number) => {
    calls.push('attach');
    return { tabId };
  }),
  detachDebugger: vi.fn(async () => {
    calls.push('detach');
  }),
  ensurePageDomain: vi.fn(async () => {
    calls.push('page');
  }),
  readScrollPosition: vi.fn(async () => {
    calls.push('readScroll');
    return scroll;
  }),
  resetDeviceMetrics: vi.fn(async () => {
    calls.push('reset');
  }),
  restoreScrollPosition: vi.fn(async (_t: unknown, pos: unknown) => {
    calls.push(`restore:${JSON.stringify(pos)}`);
  }),
}));

import { withDebuggerSession } from '@/background/debuggerSession';

describe('withDebuggerSession', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('attaches, runs, then resets, restores scroll (including y=0) and detaches in order', async () => {
    const result = await withDebuggerSession(7, {}, async ({ target }) => {
      calls.push('run');
      return target.tabId;
    });
    expect(result).toBe(7);
    expect(calls).toEqual([
      'attach',
      'page',
      'readScroll',
      'run',
      'reset',
      `restore:${JSON.stringify(scroll)}`,
      'detach',
    ]);
  });

  it('cleans up in the same order when the callback throws, and rethrows', async () => {
    await expect(
      withDebuggerSession(1, {}, async () => {
        calls.push('run');
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');
    expect(calls.slice(-3)).toEqual(['reset', `restore:${JSON.stringify(scroll)}`, 'detach']);
  });

  it('skips scroll handling when restoreScroll is false', async () => {
    await withDebuggerSession(1, { restoreScroll: false }, async () => {
      calls.push('run');
    });
    expect(calls).toEqual(['attach', 'page', 'run', 'reset', 'detach']);
  });

  it('skips the emulation reset when resetEmulation is false', async () => {
    await withDebuggerSession(1, { resetEmulation: false, restoreScroll: false }, async () => {});
    expect(calls).toEqual(['attach', 'page', 'detach']);
  });
});
