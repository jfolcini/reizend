import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

/** Two runs at the same time need two ports: TEST_PORT=4174 npm run test:browser */
const port = Number(process.env['TEST_PORT'] ?? 4173);
const ci = !!process.env['CI'];
/** A browser that is there already, under whatever name: CHROME_PATH=/usr/bin/chromium npm run test:browser */
const { CHROME_PATH } = process.env;
/** Every GitHub runner has Chrome, and so has nearly every desk. Nothing is downloaded for it. */
const chrome = CHROME_PATH ? { launchOptions: { executablePath: CHROME_PATH } } : { channel: 'chrome' };

/** A phone with Android: Chrome, fingers instead of a mouse, and the height that is left between the bars of the browser. */
const android = (width: number, height: number) => ({
  ...devices['Pixel 7'],
  ...chrome,
  viewport: { width, height },
});

const chromes = [
  { name: 'phone', use: android(412, 780) },
  { name: 'small phone', use: android(360, 640), testMatch: /screens|play/ },
  { name: 'phone on its side', use: android(780, 340), testMatch: /screens|play/ },
  {
    name: 'desk',
    use: { ...devices['Desktop Chrome'], ...chrome },
    testMatch: /screens|play|keyboard|policy/,
  },
];
const others = [
  { name: 'iPhone', use: devices['iPhone 15'] ?? {}, testIgnore: /access|keyboard/ },
  {
    name: 'Firefox',
    use: devices['Desktop Firefox'] ?? {},
    testMatch: /screens|play|keyboard|policy/,
  },
];

/**
 * ENGINES=all adds Safari's engine and Firefox, which have to be fetched before: npx playwright install webkit firefox.
 * ENGINES=iPhone or ENGINES=Firefox runs only that one.
 */
function wanted(engines = 'Chrome') {
  if (engines === 'Chrome') return chromes;
  if (engines === 'all') return [...chromes, ...others];
  const one = others.filter((p) => p.name === engines);
  if (one.length === 0) throw new Error(`ENGINES=${engines}? It can be all, iPhone or Firefox.`);
  return one;
}

/**
 * Browser tests look at the finished pages in dist/, as a reader gets them, most of them on emulated phones: that is where the
 * trainer is used. Build first: `node scripts/check.ts browser` does both. They are called *.spec.ts, so that Vitest leaves
 * them alone.
 */
export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: ci,
  // A test that passes at the second try is broken.
  retries: 0,
  // What fails ten times fails for one reason, and every failure adds some megabytes to the report.
  maxFailures: ci ? 10 : 0,
  workers: ci ? 2 : 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `node tests/browser/server.ts ${port}`,
    url: `http://127.0.0.1:${port}/index.html`,
    // A server that is still running from somewhere else would show pages that nobody has just built.
    reuseExistingServer: false,
  },
  projects: wanted(process.env['ENGINES']),
});
