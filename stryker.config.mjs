/**
 * Mutation testing: Stryker changes the code in small ways, one at a time, and looks whether a test notices. What it is for,
 * how to read a survivor and which of them are harmless is in docs/testing.md.
 *
 *   npm run test:mutation                                        everything below
 *   npm run test:mutation -- --mutate src/engine/value.ts        one file, a few minutes
 */
export default {
  mutate: ['src/engine/*.ts', '!src/engine/index.ts', 'src/app/play/state.ts'],
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.mutation.config.ts', related: false },
  // Each mutant meets only the tests that run through it, and only until the first of them fails.
  coverageAnalysis: 'perTest',
  testFiles: [
    'tests/engine.test.ts',
    'tests/engine-house.test.ts',
    'tests/{game,rules,value,play-table,play-house}.test.ts',
    'tests/properties/{cards,tricks,values,auction,game,knowledge,sheet,table-deals}.test.ts',
  ],
  // Tables and names, built once when a module is loaded: each of these mutants would need all tests again in a new process.
  ignoreStatic: true,
  // Of the cores. Two runners on a small machine need more memory than it has.
  concurrency: '50%',
  timeoutMS: 20_000,
  reporters: ['clear-text', 'progress-append-only', 'html', 'json'],
  clearTextReporter: { allowColor: false, logTests: false, reportTests: false },
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  incrementalFile: 'reports/mutation/incremental.json',
  // Stryker would rewrite paths that lead out of this folder. There are none, and it needs a compiler older than TypeScript 7.
  tsconfigFile: 'none',
  // Not needed by these tests, and copied for nothing.
  ignorePatterns: [
    '.cache',
    '.venv',
    'coverage',
    'dist',
    'docs',
    'lab',
    'reports',
    'tests/browser',
    'tools',
  ],
}
