import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      reporter: ['text-summary', 'text'],
      // Floors a few points under the current totals. Most uncovered code is React UI and
      // content-script DOM code; the capture, messaging and frame logic is above 85%.
      // Raise these as coverage grows; never lower them to land a change.
      thresholds: {
        lines: 30,
        statements: 29,
        branches: 27,
        functions: 22,
      },
    },
  },
});
