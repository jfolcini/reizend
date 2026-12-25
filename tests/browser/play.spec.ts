/** Whole deals at the table, by the official rules and by those of the pub. */
import { App, expect, test } from './app.ts';

const FAST = { speed: 'fast', coach: 'always', auction: 'bid', chatter: true } as const;

test('a whole deal, as the coach would play it, then the review', async ({ app }) => {
  await app.settings(FAST);
  await app.load('#play');
  await app.table.deal().click();
  await app.fits('the auction');
  await app.playToTheEnd();
  await app.fits('the result');
  const { page } = app;
  // Every trick can be opened and says something about the learner's card.
  const rows = page.locator('.pl-tricks:not(.pl-words) .pl-trickrow:enabled');
  if (await rows.count()) {
    await rows.first().click();
    await expect(page.locator('.pl-detail')).toBeVisible();
    await app.fits('a trick of the review');
  }
  const { games } = (await app.progress()) as { games: unknown[] };
  expect(games).toHaveLength(1);
});

test('the same number gives the same cards', async ({ app }) => {
  await app.settings(FAST);
  await app.load('#play');
  const { page } = app;
  const hand = async (): Promise<string[]> => {
    // Unfolded from the start where there is room.
    const number = page.getByLabel(/Deal number/);
    if (!(await number.isVisible())) await page.getByText('More settings').click();
    await number.fill('4711');
    await app.table.deal().click();
    await expect(page.locator('.pl-row button')).toHaveCount(10);
    return page
      .locator('.pl-row button')
      .evaluateAll((all) => all.map((x) => x.getAttribute('aria-label') ?? ''));
  };
  const first = await hand();
  await page.reload();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^New cards/ }).click();
  await page.getByRole('button', { name: /^Put them away/ }).click();
  expect(await hand()).toEqual(first);
});

test('a deal survives a reload in the middle of it', async ({ app }) => {
  await app.settings({ ...FAST, auction: 'skip' });
  await app.load('#play');
  const { page } = app;
  await page.getByRole('button', { name: /^Defend/ }).click();
  await app.table.deal().click();
  await expect(app.table.turn()).toBeVisible({ timeout: 30_000 });
  await app.followCoach();
  await expect(app.table.turn().or(app.table.result())).toBeVisible({ timeout: 30_000 });
  const cards = await page.locator('.pl-row button').count();
  await page.reload();
  await expect(page.locator('.pl-row button')).toHaveCount(cards);
  await app.playToTheEnd();
});

test('a card can be taken back', async ({ app }) => {
  await app.settings({ ...FAST, auction: 'skip' });
  await app.load('#play');
  const { page } = app;
  await page.getByRole('button', { name: /^Defend/ }).click();
  await app.table.deal().click();
  await expect(app.table.turn()).toBeVisible({ timeout: 30_000 });
  const before = await page.locator('.pl-row button').count();
  await app.table
    .playable()
    .first()
    .click({ position: { x: 10, y: 20 } });
  await expect(page.locator('.pl-row button')).toHaveCount(before - 1);
  await page.getByRole('button', { name: /^Take back/ }).click();
  await expect(page.locator('.pl-row button')).toHaveCount(before);
  await expect(app.table.turn()).toBeVisible();
});

test.describe('by the rules of the pub', () => {
  const PUB = { ...FAST, auction: 'skip', rules: 'pub' } as const;

  test('a Ramsch when nobody wants to play', async ({ app }) => {
    await app.settings({ ...PUB, pub: { kontra: 'anyone', ramsch: 'plain' } });
    await app.load('#play');
    await app.page.getByRole('button', { name: /^Ramsch/ }).click();
    await app.table.deal().click();
    await expect(app.page.locator('.pl-chip')).toHaveText('Ramsch', { timeout: 30_000 });
    await app.fits('a Ramsch');
    await app.playToTheEnd();
    await expect(app.page.locator('.pl-mat h2')).toHaveText(/Verloren|Davongekommen|Durchmarsch/);
    await app.fits('the result of a Ramsch');
  });

  test('two cards go round before it', async ({ app }) => {
    await app.settings({ ...PUB, pub: { kontra: 'off', ramsch: 'push' } });
    await app.load('#play');
    const { page } = app;
    await page.getByRole('button', { name: /^Ramsch/ }).click();
    await app.table.deal().click();
    const look = page.getByRole('button', { name: /^Aufnehmen/ });
    await expect(look).toBeVisible({ timeout: 30_000 });
    await app.fits('the push');
    await look.click();
    await expect(page.locator('.pl-row button')).toHaveCount(12);
    // Jacks may not be handed on. They stand in front, so the last cards are safe.
    // The table takes no second tap within a quarter of a second, so the second card may need another try.
    const hand = page.locator('.pl-row button');
    for (const left of [11, 10])
      await expect(async () => {
        if ((await hand.count()) > left)
          await app.table
            .playable()
            .last()
            .click({ position: { x: 10, y: 20 } });
        await expect(hand).toHaveCount(left, { timeout: 500 });
      }).toPass();
    await app.fits('two cards chosen');
    await page.getByRole('button', { name: /^(Weitergeben|Drücken)/ }).click();
    await expect(page.locator('.pl-row button')).toHaveCount(10);
    await app.playToTheEnd();
  });

  test('Kontra by the learner', async ({ app }) => {
    await app.settings({ ...PUB, pub: { kontra: 'anyone', ramsch: 'off' } });
    await app.load('#play');
    const { page } = app;
    // Cards for which it is a real question. Afterwards there is one button of this name: the word itself.
    await page.getByRole('button', { name: /^Kontra/ }).click();
    await app.table.deal().click();
    const kontra = page.getByRole('button', { name: /^Kontra/ });
    await expect(kontra).toBeVisible({ timeout: 30_000 });
    await app.fits('the moment for a Kontra');
    await kontra.click();
    await expect(page.locator('.pl-contract')).toContainText(/Kontra ×2|Re ×4/);
    await app.playToTheEnd();
    await expect(page.locator('.pl-mat')).toContainText(/Kontra/);
  });
});

test('a link for certain cards is followed once: coming back leaves the table as it was', async ({ app }) => {
  await app.settings({ ...FAST, auction: 'skip' });
  await app.load('#play-defend');
  const { page } = app;
  await expect(page).toHaveURL(/#play$/);
  await expect(page.getByRole('button', { name: /^Defend/ })).toHaveAttribute('aria-pressed', 'true');
  await app.table.deal().click();
  await expect(app.table.turn()).toBeVisible({ timeout: 30_000 });
  const cards = await page.locator('.pl-row button').count();
  await app.open('#path');
  await page.goBack();
  await expect(page.locator('.pl-row button')).toHaveCount(cards);
});

test('two windows share one table: whoever comes back to the other one finds it as it was left here', async ({
  app,
  context,
}) => {
  await app.settings({ ...FAST, auction: 'skip' });
  await app.load('#play');
  const { page } = app;
  const other = new App(await context.newPage());
  await other.load('#play');
  // A browser without a screen shows every window. This one is out of sight for a while.
  const show = (visible: boolean): Promise<void> =>
    other.page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, !visible);
  await show(false);
  await page.getByRole('button', { name: /^Defend/ }).click();
  await app.table.deal().click();
  await expect(app.table.turn()).toBeVisible({ timeout: 30_000 });
  await expect(other.page.locator('.pl-row button')).toHaveCount(0);
  await show(true);
  await expect(other.page.locator('.pl-row button')).toHaveCount(
    await page.locator('.pl-row button').count(),
  );
});
