import { describe, expect, it } from 'vitest';
import { compareSemver, isNewerVersion, parseSemver } from '@/shared/semver';

describe('parseSemver', () => {
  it('parses plain, v-prefixed, partial, prerelease and build versions', () => {
    expect(parseSemver('2.1.0')).toEqual({ major: 2, minor: 1, patch: 0, prerelease: [] });
    expect(parseSemver('v10.20.30')).toEqual({ major: 10, minor: 20, patch: 30, prerelease: [] });
    expect(parseSemver('3.4')).toEqual({ major: 3, minor: 4, patch: 0, prerelease: [] });
    expect(parseSemver('1.0.0-rc.1')?.prerelease).toEqual(['rc', '1']);
    expect(parseSemver('1.0.0+build.5')?.prerelease).toEqual([]);
  });

  it('rejects junk', () => {
    for (const bad of ['', 'latest', '1.2.3.4', 'x.y.z', '1..2', '-1.0.0']) {
      expect(parseSemver(bad)).toBeNull();
    }
  });
});

describe('compareSemver', () => {
  it('orders numerically, not lexically', () => {
    expect(compareSemver('2.10.0', '2.9.0')).toBe(1);
    expect(compareSemver('2.1.0', '2.1.0')).toBe(0);
    expect(compareSemver('1.9.9', '2.0.0')).toBe(-1);
    expect(compareSemver('2.1.10', '2.1.9')).toBe(1);
  });

  it('treats a missing component as zero and ignores a leading v and build metadata', () => {
    expect(compareSemver('v2.1', '2.1.0')).toBe(0);
    expect(compareSemver('2.1.0+a', '2.1.0+b')).toBe(0);
  });

  it('ranks prereleases below the release and orders them by identifier', () => {
    expect(compareSemver('1.0.0-alpha', '1.0.0')).toBe(-1);
    expect(compareSemver('1.0.0', '1.0.0-rc.1')).toBe(1);
    expect(compareSemver('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.2', '1.0.0-alpha.10')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.beta')).toBe(-1);
    expect(compareSemver('1.0.0-beta', '1.0.0-alpha')).toBe(1);
    expect(compareSemver('1.0.0-rc.1', '1.0.0-rc.1')).toBe(0);
  });

  it('returns null when either side is invalid', () => {
    expect(compareSemver('nope', '1.0.0')).toBeNull();
    expect(compareSemver('1.0.0', 'nope')).toBeNull();
  });
});

describe('isNewerVersion', () => {
  it('is true only for a strictly newer valid version', () => {
    expect(isNewerVersion('2.2.0', '2.1.0')).toBe(true);
    expect(isNewerVersion('2.1.0', '2.1.0')).toBe(false);
    expect(isNewerVersion('2.0.9', '2.1.0')).toBe(false);
    expect(isNewerVersion('garbage', '2.1.0')).toBe(false);
  });
});
