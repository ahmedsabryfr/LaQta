import { describe, expect, it } from 'vitest';
import {
  GITHUB_LATEST_RELEASE_API_URL,
  GITHUB_REPO_SLUG,
  GITHUB_REPO_URL,
  NEW_ISSUE_URL,
  PRIVACY_POLICY_URL,
} from '@/shared/links';

describe('GitHub links', () => {
  it('spell the repository as ahmedsabryfr/LaQta and derive every URL from one slug', () => {
    expect(GITHUB_REPO_SLUG).toBe('ahmedsabryfr/LaQta');
    expect(GITHUB_REPO_URL).toBe('https://github.com/ahmedsabryfr/LaQta');
    expect(GITHUB_LATEST_RELEASE_API_URL).toBe(
      'https://api.github.com/repos/ahmedsabryfr/LaQta/releases/latest'
    );
    expect(NEW_ISSUE_URL.startsWith(`${GITHUB_REPO_URL}/`)).toBe(true);
    expect(PRIVACY_POLICY_URL.startsWith(`${GITHUB_REPO_URL}/`)).toBe(true);
  });
});
