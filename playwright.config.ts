import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const ci = !!process.env['CI'];

/**
 * Browser tests look at the finished pages in dist/, as a reader gets them. Build first: `node scripts/check.ts browser` does both.
 * They are called *.spec.ts, so that Vitest leaves them alone.
 */
export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: ci,
  // A test that passes at the second try is broken.
  retries: 0,
  workers: ci ? 2 : 1,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    // The pages need no server.
    baseURL: `${pathToFileURL(path.resolve(import.meta.dirname, 'dist')).href}/`,
    // Every GitHub runner has Chrome, and so has nearly every desk. Nothing is downloaded.
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: devices['Pixel 7'] },
    { name: 'desk', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
