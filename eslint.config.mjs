import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';

// Layering guardrails (see docs/architecture/README.md "Where code goes").
// Imports are either `@/...` aliases or relative paths, so each folder is banned in both forms.
const folderPatterns = (names) =>
  names.flatMap((n) => [`@/${n}`, `@/${n}/**`, `**/${n}`, `**/${n}/**`]);
const restrict = (names, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: folderPatterns(names), message }] }],
});
const PAGES = ['popup', 'editor', 'welcome', 'release-notes', 'update'];
const otherPages = (page) => PAGES.filter((p) => p !== page);

export default tseslint.config(
  {
    ignores: [
      'dist/',
      '.claude/',
      '.agent/',
      '.parcel-cache/',
      'node_modules/',
      'coverage/',
      'src/icons/*.json',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser, chrome: 'readonly' },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  prettier,
  {
    files: [
      'src/background/**/*.{ts,tsx}',
      'src/content/**/*.{ts,tsx}',
      'src/shared/**/*.{ts,tsx}',
    ],
    rules: restrict(
      ['pages', 'ui', 'store'],
      'background/, content/ and shared/ must not import from pages/, ui/ or store/.'
    ),
  },
  {
    files: ['src/ui/**/*.{ts,tsx}', 'src/store/**/*.{ts,tsx}'],
    rules: restrict(
      ['pages'],
      'ui/ and store/ are shared by pages and must not import from pages/.'
    ),
  },
  ...PAGES.map((page) => ({
    files: [`src/pages/${page}/**/*.{ts,tsx}`],
    rules: restrict(
      otherPages(page),
      `pages/${page} must not import from another page. Move shared code to ui/ or store/.`
    ),
  })),
  {
    files: ['scripts/**/*.{js,mjs}', 'tests/**/*.mjs', '*.config.{js,mjs}'],
    languageOptions: { globals: globals.node },
  }
);
