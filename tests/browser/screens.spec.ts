/** Every screen on every device: it opens, nothing complains, and everything on it fits and can be tapped. */

import { INFO } from '../../src/app/drills/info.ts';
import { PARTS } from '../../src/app/shell-route.ts';
import { GAMES } from '../../src/content/games/index.ts';
import { SCENARIOS } from '../../src/content/scenarios/index.ts';
import { LEVELS } from '../../src/lessons/levels.ts';
import { expect, test } from './app.ts';

test('the main screens', async ({ app }) => {
  await app.load();
  for (const route of [
    '#path',
    '#train',
    '#mixed',
    '#play',
    '#options',
    ...PARTS.map((p) => `#phrases-${p}`),
  ]) {
    await app.open(route);
    await app.fits(route);
  }
});

for (const { n, id } of LEVELS) {
  test(`level ${n}: lesson, exercises, games and puzzles`, async ({ app }) => {
    await app.load();
    const routes = [
      `#train-${id}`,
      `#lesson-${id}`,
      ...INFO.filter((x) => x.level === id).map((x) => `#drill-${x.id}`),
      ...GAMES.filter((x) => x.level === id).map((x) => `#game-${x.id}`),
      ...SCENARIOS.filter((x) => x.level === id).map((x) => `#puzzle-${x.id}`),
    ];
    for (const route of routes) {
      await app.open(route);
      await app.fits(route);
    }
  });
}

test('an address that does not exist leads to the path', async ({ app }) => {
  await app.load('#nothing-here');
  await expect(app.page.getByRole('link', { name: /Read level 1/ }).first()).toBeVisible();
});
