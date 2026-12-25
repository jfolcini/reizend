/**
 * The whole app in real browsers, most of it on emulated phones: that is where it is used. `npm run e2e` builds the
 * pages first; `npx playwright test --project=iphone` runs one device.
 *
 * CHROME_PATH=/path/to/chrome uses a browser that is there already instead of the one Playwright would download.
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const CI = !!process.env.CI;
const chrome = process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : {};
/** A phone with Android: Chrome, fingers instead of a mouse, and the height that is left between the bars. */
const android = (width: number, height: number) => ({
  ...devices['Pixel 7'],
  ...chrome,
  viewport: { width, height },
});

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.cache/e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['github'], ['html', { open: 'never', outputFolder: 'e2e-report' }]] : [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', locale: 'en-GB' },
  webServer: {
    command: `node e2e/server.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: !CI,
  },
  projects: [
    { name: 'android', use: android(412, 780) },
    { name: 'small-phone', use: android(360, 640), testIgnore: /access|keyboard|lessons/ },
    { name: 'phone-on-its-side', use: android(780, 340), testMatch: /screens|play/ },
    { name: 'iphone', use: devices['iPhone 15'], testIgnore: /access|keyboard/ },
    {
      name: 'desktop-chrome',
      use: { ...devices['Desktop Chrome'], ...chrome },
      testMatch: /screens|keyboard|play/,
    },
    { name: 'desktop-firefox', use: devices['Desktop Firefox'], testMatch: /keyboard|play/ },
  ],
});
