import { describe, expect, it } from 'vitest';
import { updatedToVersion } from '@/background/onboarding';

describe('updatedToVersion', () => {
  it('returns the new version after a real update', () => {
    expect(updatedToVersion({ reason: 'update', previousVersion: '2.1.0' }, '2.2.0')).toBe('2.2.0');
  });

  it('returns null for installs, browser updates and other reasons', () => {
    expect(updatedToVersion({ reason: 'install' }, '2.2.0')).toBeNull();
    expect(updatedToVersion({ reason: 'chrome_update' }, '2.2.0')).toBeNull();
    expect(updatedToVersion({ reason: 'shared_module_update' }, '2.2.0')).toBeNull();
  });

  it('returns null for a reload that kept the same version, or an unknown previous version', () => {
    expect(updatedToVersion({ reason: 'update', previousVersion: '2.2.0' }, '2.2.0')).toBeNull();
    expect(updatedToVersion({ reason: 'update' }, '2.2.0')).toBeNull();
  });
});
