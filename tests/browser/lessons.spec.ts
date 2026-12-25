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
  const third = page.getByRole('navigation', { name: 'Contents' }).locator('ol button').nth(2);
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

test('the contents of a lesson are no address: a reload comes back to where the reader was', async ({
  app,
}) => {
  await app.load('#lesson-karo');
  const { page } = app;
  const contents = page.getByRole('button', { name: /Contents/ });
  const go = async (i: number): Promise<void> => {
    await contents.click();
    await page.getByRole('navigation', { name: 'Contents' }).locator('ol button').nth(i).click();
    await expect(contents).toContainText(new RegExp(`^Contents, section ${i + 1}`));
  };
  await go(2);
  await expect(page).toHaveURL(/#lesson-karo$/);
  await go(4);
  await page.reload();
  await expect(contents).toContainText(/^Contents, section 5/);
});

test('only the foot of a lesson says that it has been read, not an address that somebody opens', async ({
  app,
}) => {
  const read = async (): Promise<string[]> => Object.keys((await app.progress())['done'] ?? {});
  await app.load('#train-herz');
  await app.settled();
  expect(await read()).not.toContain('lesson-herz');
  await app.page.goto('/herz.html');
  await app.page.locator('#onward a').first().click();
  // The address with the news in it is replaced by the plain one, so that a bookmark does not say it again.
  await expect(app.page).toHaveURL(/index\.html#(train|level)-herz$/);
  await expect.poll(read).toContain('lesson-herz');
});
