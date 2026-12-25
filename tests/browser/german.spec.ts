/** The German words in the texts: they come once per page, they can be hidden, and the choice is remembered. */
import type { Locator, Page } from '@playwright/test';
import { LEVELS } from '../../src/content/levels.ts';
import { expect, test } from './app.ts';

const glosses = (page: Page): Locator => page.locator('.gl');
const hidden = (page: Page): Locator =>
  page.getByRole('group', { name: 'German words in the text' }).getByRole('button', { name: /^Hidden/ });

test('hidden in the options, they are gone from every text and stay on the buttons', async ({ app }) => {
  await app.load('#lesson-karo');
  await expect(glosses(app.page).first()).toBeVisible();
  await app.open('#options');
  await app.page.getByRole('switch', { name: /^German words in the text/ }).click();
  for (const route of [
    '#lesson-karo',
    '#puzzle-one-trump-missing',
    '#game-first-game',
    '#drill-legal-cards',
  ]) {
    await app.open(route);
    await expect(glosses(app.page)).toHaveCount(0);
    await expect(app.page.locator('.app-main .duo-de').first()).toBeAttached();
  }
  await app.page.reload();
  await expect(app.page.locator('.drill')).toBeVisible();
  await expect(glosses(app.page)).toHaveCount(0);
});

test('a lesson on a page of its own remembers the choice, too', async ({ app, page }) => {
  await page.goto('/karo.html');
  const shown = await glosses(page).count();
  expect(shown).toBeGreaterThan(40);
  await hidden(page).click();
  await expect(glosses(page)).toHaveCount(0);
  await page.reload();
  await expect(hidden(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(glosses(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^Shown/ }).click();
  await expect(glosses(page)).toHaveCount(shown);
  expect(app).toBeDefined();
});

test('the title of a lesson and its German take two lines of a narrow phone', async ({ app }) => {
  await app.page.setViewportSize({ width: 360, height: 640 });
  await app.load('#lesson-karo');
  for (const { id } of LEVELS) {
    await app.open(`#lesson-${id}`);
    const bar = await app.page.locator(`.reading.lv-${id} .ihead`).boundingBox();
    // As high as the arrow in it has to be for a thumb.
    expect(bar?.height, id).toBe(52);
  }
});

test('every step of a game says its words afresh, on the way back as well', async ({ app }) => {
  await app.load('#game-first-game');
  const text = app.page.locator('.gs-text');
  const [back, next] = [/^Back/, /^Next/].map((name) =>
    app.page.locator('.gs-nav').getByRole('button', { name }),
  );
  const seen: (string | null)[] = [];
  for (let step = 0; step < 3; step++) {
    seen.push(await text.textContent());
    await app.speaksGerman(`step ${step + 1}`);
    await next!.click();
  }
  for (const before of seen.reverse()) {
    await back!.click();
    await expect(text).toHaveText(before!);
  }
});
