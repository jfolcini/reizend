import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Otherwise it follows the "preserve" in tsconfig.*.json, which is there for the type checker.
  oxc: { jsx: { runtime: 'automatic', importSource: '#ui', development: false } },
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
      // Just under what the tests reached on 25 December 2026. Raise a number when more is tested, lower it only with a reason.
      // Screens stand lower because these tests only draw them. Who presses the buttons is in tests/browser, and not counted here.
      // src/ui went down with Vue: who gets the German words when a page changes (settle in gloss.tsx) needs a page, too.
      thresholds: {
        'src/engine/**': { statements: 99, branches: 97, functions: 99, lines: 99 },
        'src/ai/**': { statements: 97, branches: 95, functions: 95, lines: 98 },
        'src/coach/**': { statements: 95, branches: 93, functions: 93, lines: 96 },
        'src/content/**': { statements: 97, branches: 92, functions: 99, lines: 98 },
        'src/lessons/**': { statements: 91, branches: 70, functions: 89, lines: 91 },
        'src/ui/**': { statements: 82, branches: 64, functions: 72, lines: 82 },
        'src/app/*.{ts,tsx}': { statements: 74, branches: 70, functions: 69, lines: 76 },
        'src/app/play/**': { statements: 81, branches: 78, functions: 74, lines: 82 },
        'src/app/drills/**': { statements: 85, branches: 71, functions: 78, lines: 86 },
      },
    },
  },
})
