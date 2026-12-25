/** The exercises of level 5 that no other level has. */
import type { Locator, Page } from '@playwright/test';
import { LEAD_DEAL } from '../../src/content/games/kontra.ts';
import { cardName, parseCards } from '../../src/engine/index.ts';
import { expect, test } from './app.ts';

const lesson = async (page: Page): Promise<void> => {
  await page.goto('/kontra.html');
  await expect(page.locator('#onward')).toBeAttached();
};

test('the first exercise leads the card that is tapped, in both seats', async ({ app }) => {
  const { page } = app;
  await lesson(page);
  const table = page.locator('.lbs');
  for (const card of parseCards(LEAD_DEAL.you)) {
    const name = cardName(card);
    await table.locator('.hand').getByRole('button', { name }).click();
    await expect(table.locator('.lbs-trick figure:first-child').getByRole('img', { name })).toHaveCount(2);
  }
});

test('a dead suit: the same two cards, and the seat turns the answer round', async ({ app }) => {
  const { page } = app;
  await lesson(page);
  const dead = page.locator('.dead');
  const answer = async (seat: RegExp, card: RegExp): Promise<Locator> => {
    await dead.getByRole('button', { name: seat }).click();
    // Nobody is told the answer for the other seat.
    await expect(dead.locator('.both-out')).toContainText('Choose first, then look.');
    await dead.getByRole('button', { name: card }).click();
    return dead.locator('.both-out strong');
  };
  await expect(await answer(/He plays next/, /the highest diamond/)).toContainText('You two 62');
  await expect(await answer(/He plays last/, /the highest diamond/)).toContainText('You two 55');
  await expect(await answer(/He plays next/, /another suit/)).toContainText('You two 58');
  await expect(await answer(/He plays last/, /another suit/)).toContainText('You two 61');
});

test('who is out of what: the keyboard goes on where the exercise goes on', async ({ app }) => {
  const { page } = app;
  await lesson(page);
  const drill = page.locator('.void');
  const press = async (name: RegExp): Promise<void> => {
    await drill.getByRole('button', { name }).focus();
    await page.keyboard.press('Enter');
  };
  for (let trick = 1; trick < 4; trick++) await press(/Next trick/);
  await press(/Turn it over/);
  await expect(drill.locator('.void-ask > p')).toBeFocused();
  await press(/^Left has no spades/);
  await press(/Check/);
  await expect(drill.getByRole('button', { name: /Next round/ })).toBeFocused();
});

test('the whole game: once cards are played, nothing moves under the thumb', async ({ app }) => {
  const { page } = app;
  await lesson(page);
  const game = page.locator('#game .gs');
  const next = game.locator('.gs-nav').getByRole('button').last();
  const height = (): Promise<number> =>
    game.evaluate((e) => {
      const buttons = e.querySelector('.gs-nav')!.getBoundingClientRect();
      return Math.round(buttons.top - e.getBoundingClientRect().top);
    });
  const seen = new Set<number>();
  for (let step = 1; step < 15; step++) {
    if (step > 3) seen.add(await height());
    // Any answer opens the way. What it was, does not matter here.
    const answers = game.locator('.gs-ask').getByRole('button');
    if (await answers.count()) await answers.first().click();
    await next.click();
    await expect(game.locator('.gs-step')).toContainText(`${step + 1}`);
  }
  expect([...seen]).toHaveLength(1);
});
