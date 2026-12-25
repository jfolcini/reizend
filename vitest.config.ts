import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 60_000,
    // Hooks build pages and play deals just like tests, and a busy machine needs its time for that.
    hookTimeout: 60_000,
    // A test that checks nothing fails. Checks inside of helper functions count, which a linter could not see.
    expect: { requireAssertions: true },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // Generated numbers, and a page that only exists to look at the deck.
      exclude: ['src/ai/weights.ts', 'src/ui/sheet.tsx'],
      reporter: ['text-summary', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
