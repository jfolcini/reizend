/** Without a mouse and without a finger. */
import type { Page } from '@playwright/test';
import { expect, test } from './app.ts';

const FAST = { speed: 'fast', coach: 'always', auction: 'skip' } as const;

/**
 * Presses Tab until the focus is on a control with this name, or Shift and Tab to go `back`. In Firefox the focus also stops
 * at everything that scrolls, and such a box begins with the words of its first button: that does not count.
 */
async function tabTo(page: Page, name: RegExp, { most = 60, back = false } = {}): Promise<void> {
  const way: string[] = [];
  for (let i = 0; i < most; i++) {
    const here = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e?.matches('a, button, input, select, summary')) return `(${e?.localName ?? 'nothing'})`;
      return `${e.getAttribute('aria-label') ?? ''} ${e.textContent}`.trim();
    });
    if (name.test(here)) return;
    way.push(here.slice(0, 20));
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`${name} cannot be reached with ${most} times Tab: ${way.join(' > ')}`);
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
  await tabTo(page, /^Coach/, { most: 80 });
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
    // The tabs come before the screen, and a new screen takes the focus: from there it is a few steps back.
    await tabTo(app.page, new RegExp(`^${name}`), { back: hash !== '#train' });
    await app.page.keyboard.press('Enter');
    await expect(app.page).toHaveURL(new RegExp(`${hash}$`));
    await expect(app.page.locator('main')).toBeFocused();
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
  await tabTo(page, /^Coach/, { most: 80 });
  await page.keyboard.press('Enter');
  await tabTo(page, /^Show me/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.pl-answer')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect.poll(lost).toBe(false);
  await tabTo(page, /^Menu/, { most: 80 });
  await page.keyboard.press('Enter');
  await tabTo(page, /^Score sheet/);
  await page.keyboard.press('Enter');
  // One panel after the other is a new one: it takes the focus and says its name.
  await expect(page.getByRole('dialog', { name: /^Score sheet/ })).toBeFocused();
});
