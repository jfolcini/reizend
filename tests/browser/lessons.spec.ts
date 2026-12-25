/** The lessons, inside the trainer and on pages of their own. */
import { LEVELS } from '../../src/lessons/levels.ts';
import { expect, test } from './app.ts';

for (const { n, id } of LEVELS) {
  test(`level ${n} on its own page: fits, and every link leads somewhere`, async ({ app, page, baseURL }) => {
    await page.goto(`/${id}.html`);
    await expect(page.locator('#onward')).toBeVisible();
    const list = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!),
    );
    const inside = list.filter((href) => href.startsWith('#')).map((href) => href.slice(1));
    const missing = await page.evaluate(
      (ids) => ids.filter((x) => !document.querySelector(`#${CSS.escape(x)}`)),
      inside,
    );
    expect(missing).toEqual([]);
    for (const file of new Set(
      list.filter((href) => href.startsWith('./')).map((href) => href.split('#')[0]!),
    ))
      expect((await page.request.get(new URL(file, `${baseURL}/`).href)).status(), file).toBe(200);
    expect(app).toBeDefined();
  });
}

test('a lesson remembers where the reader was, and when he has reached the end', async ({ app }) => {
  await app.load('#lesson-karo');
  const { page } = app;
  const contents = page.getByRole('button', { name: /Contents/ });
  await contents.click();
  const third = page.getByRole('navigation', { name: 'Contents' }).getByRole('button').nth(2);
  await third.click();
  await expect(contents).toContainText(/^Contents, section 3/);
  // A click of Playwright scrolls to the head of the lesson first, although it is in sight. A finger does not.
  const back = await page.getByRole('link', { name: /^Back to level 1/ }).boundingBox();
  await page.touchscreen.tap(back!.x + 12, back!.y + 12);
  await expect(page).toHaveURL(/#train-karo$/);
  await app.open('#path');
  await page
    .getByRole('link', { name: /Go on reading/ })
    .first()
    .click();
  await expect(contents).toContainText(/^Contents, section 3/);
  await page.locator('#onward').scrollIntoViewIfNeeded();
  await expect
    .poll(async () => Object.keys((await app.progress())['done'] as object))
    .toContain('lesson-karo');
});
