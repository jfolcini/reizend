/**
 * The security policy of the pages (scripts/csp.ts) allows what the pages do and nothing else. A style or a script that it blocks
 * would only be missing, without a word, so every page is opened and listened to.
 */
import { expect, type Page, test } from '@playwright/test';
import { PAGES } from '../../scripts/build.ts';

/** Everything the page complains about from now on. */
async function listen(page: Page): Promise<string[]> {
  const heard: string[] = [];
  page.on('pageerror', (e) => heard.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') heard.push(m.text());
  });
  page.on('request', (r) => {
    if (!/^(?:blob|data|http:\/\/127\.0\.0\.1):/.test(r.url())) heard.push(`request to ${r.url()}`);
  });
  await page.exposeFunction('blocked', (what: string) => heard.push(`blocked: ${what}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (globalThis as unknown as { blocked: (what: string) => void }).blocked(
        `${e.effectiveDirective} ${e.blockedURI}`,
      );
    });
  });
  return heard;
}

for (const id of Object.keys(PAGES))
  test(`${id} opens without a complaint`, async ({ page }) => {
    const heard = await listen(page);
    await page.goto(`${id}.html`);
    await page.evaluate(() => document.fonts.ready);
    expect(heard).toEqual([]);
    // The pre-rendered styles have arrived as well.
    const lost = await page.evaluate(
      () => [...document.querySelectorAll<HTMLElement>('[style]')].filter((e) => e.style.length === 0).length,
    );
    expect(lost).toBe(0);
  });

test('the computer players start in their worker', async ({ page }) => {
  const heard = await listen(page);
  const worker = page.waitForEvent('worker');
  await page.goto('index.html#play');
  await page.getByRole('button', { name: /deal the cards/i }).click();
  expect((await worker).url()).toMatch(/^blob:/);
  expect(heard).toEqual([]);
});

test('nothing gets out, whatever runs in the page', async ({ page }) => {
  await page.goto('karo.html');
  // The policy itself has to say no: without a network everything would fail anyway.
  const blocked = await page.evaluate(async () => {
    const seen: string[] = [];
    document.addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective));
    const image = new Image();
    image.src = 'https://example.org/pixel.png';
    const script = document.createElement('script');
    script.textContent = 'document.title = "taken over"';
    document.head.append(script);
    await fetch('https://example.org/').catch(() => null);
    await new Promise((resolve) => setTimeout(resolve, 100));
    return seen.sort();
  });
  expect(blocked).toEqual(['connect-src', 'img-src', 'script-src-elem']);
  await expect(page).not.toHaveTitle('taken over');
});
