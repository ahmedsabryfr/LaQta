import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async (channel: string | undefined) => {
  vi.resetModules();
  if (channel === undefined) vi.stubEnv('LAQTA_CHANNEL', '');
  else vi.stubEnv('LAQTA_CHANNEL', channel);
  return import('@/shared/buildChannel');
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('build channel', () => {
  it('is the store channel unless LAQTA_CHANNEL is exactly "github"', async () => {
    for (const value of [undefined, '', 'store', 'GitHub', 'github ']) {
      const mod = await load(value);
      expect(mod.BUILD_CHANNEL).toBe('store');
      expect(mod.IS_GITHUB_CHANNEL).toBe(false);
    }
  });

  it('is the github channel when LAQTA_CHANNEL is "github"', async () => {
    const mod = await load('github');
    expect(mod.BUILD_CHANNEL).toBe('github');
    expect(mod.IS_GITHUB_CHANNEL).toBe(true);
  });
});
