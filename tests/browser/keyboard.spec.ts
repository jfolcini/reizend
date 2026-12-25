/** Without a mouse and without a finger. */
import { expect, test } from './app.ts';

const FAST = { speed: 'fast', coach: 'always', auction: 'skip' } as const;

/** Presses Tab until the focus is on something with this name. */
async function tabTo(page: import('@playwright/test').Page, name: RegExp, most = 60): Promise<void> {
  for (let i = 0; i < most; i++) {
    const here = await page.evaluate(() => {
      const e = document.activeElement;
      return e ? `${e.getAttribute('aria-label') ?? ''} ${e.textContent ?? ''}`.trim() : '';
    });
    if (name.test(here)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`${name} cannot be reached with ${most} times Tab`);
}

test('a trick with the keyboard, and Escape closes a panel', async ({ app }) => {
  await app.settings(FAST);
  await app.load('#play');
  const { page } = app;
  await tabTo(page, /^Defend/);
  await page.keyboard.press('Enter');
  await tabTo(page, /^Geben/);
  await page.keyboard.press('Enter');
  await expect(app.table.turn()).toBeVisible({ timeout: 30_000 });
  // The focus comes to the hand by itself when it is the learner's turn.
  await expect(page.locator('.pl-row button:focus')).toHaveCount(1);
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(ring).not.toBe('none');
  await tabTo(page, /^Coach/, 80);
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Coach' });
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  const before = await page.locator('.pl-row button').count();
  await app.table.playable().first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pl-row button')).toHaveCount(before - 1);
});

test('the way through the four tabs', async ({ app }) => {
  await app.load();
  for (const [name, hash] of [
    ['Train', '#train'],
    ['Play', '#play'],
    ['Phrases', '#phrases'],
    ['Path', '#path'],
  ]) {
    await tabTo(app.page, new RegExp(`^${name}`));
    await app.page.keyboard.press('Enter');
    await expect(app.page).toHaveURL(new RegExp(`${hash}$`));
    // The new screen takes the focus when it has been drawn.
    await app.settled();
  }
});

test('the focus is never lost when a button goes: skat, coach, and the panels', async ({ app }) => {
  await app.settings({ ...FAST, auction: 'bid', strength: 'beginner' });
  await app.load('#play-alone');
  const { page } = app;
  const lost = (): Promise<boolean> => page.evaluate(() => document.activeElement === document.body);
  await tabTo(page, /^Geben/);
  await page.keyboard.press('Enter');
  const pickup = page.getByRole('button', { name: /^Aufnehmen/ });
  const yes = page.locator('.pl-big.yes:enabled').first();
  const word = (): Promise<string> => page.locator('.pl-contract').innerText();
  for (let i = 0; i < 12; i++) {
    await expect(yes.or(pickup).first()).toBeVisible({ timeout: 30_000 });
    if (await pickup.count()) break;
    const before = await word();
    await yes.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await pickup.count()) > 0 || (await word()) !== before).toBe(true);
  }
  await pickup.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pl-row button')).toHaveCount(12);
  await expect.poll(lost).toBe(false);
  await tabTo(page, /^Coach/, 80);
  await page.keyboard.press('Enter');
  await tabTo(page, /^Show me/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.pl-answer')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect.poll(lost).toBe(false);
  await tabTo(page, /^Menu/, 80);
  await page.keyboard.press('Enter');
  await tabTo(page, /^Score sheet/);
  await page.keyboard.press('Enter');
  // One panel after the other is a new one: it takes the focus and says its name.
  await expect(page.getByRole('dialog', { name: /^Score sheet/ })).toBeFocused();
});
